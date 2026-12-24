import { generateText, NoObjectGeneratedError, Output, streamText } from "ai";
import type { ProjectType } from "@/lib/types";
import type { SiteSpec } from "@/lib/projects/content";
import { THEMES } from "@/lib/projects/theme";
import { renderSiteFiles } from "@/lib/projects/templates";
import { runStaticChecks } from "@/lib/projects/runtime-check";
import { assertReactPreviewRenders } from "@/lib/runtime/react-render-check";
import { ModelNotConfiguredError, ModelRequestError, modelRequestMessage, resolveModelAttempts } from "./provider";
import { normalizeDraftProjectType, siteDraftSchema, type SiteDraft } from "./site-plan";

const BUILD_SYSTEM_PROMPT = `你是一名资深中文品牌与网站策划。请根据用户需求输出结构化站点蓝图，供确定性渲染器生成真实可运行的 HTML/CSS/JS 项目。
要求：
1. 所有文案使用自然、具体、克制的中文，不要空泛套话，不要出现“Lorem ipsum”。
2. 必须符合用户指定行业、城市、品牌、活动和项目类型；没有提到的信息自行合理补全。
3. 数组长度是硬性上限：services 和 cases 各最多 6 条，stats 最多 4 条，process 最多 5 条，testimonials 最多 4 条，summary 最多 5 条。company_site 至少 3 个服务、3 个案例、3 条客户评价；landing_page 至少 3 个数据亮点、3 个流程；web_app 至少 3 个数据标签。
4. 根据品牌和活动气质主动选择 theme：warm、ink、blue、green、rose、sunset、violet、ocean 中挑最贴合的一套，不要默认总用 warm。
5. 不要输出 HTML、Markdown 或代码块，只输出结构化字段。
6. suggestions 必须给出恰好 3 条基于用户需求和本次生成结果的继续修改建议，每条不超过 40 字，具体、可执行，不要空泛。`;

export interface GeneratedSite {
  spec: SiteSpec;
  files: Array<{ path: string; content: string }>;
  provider: "openai" | "gateway";
  projectName: string;
  summary: string[];
  assistantMessage: string;
  suggestions: string[];
  /** 模型本次生成中暴露出来的中间思考文本；没有时为空。 */
  reasoning: string | null;
}

export interface GenerationProgress {
  reasoning?: string | null;
  detail?: string | null;
}

function describePartialDraft(partial: unknown): string | null {
  const draft = (partial ?? null) as Partial<SiteDraft> | null;
  if (!draft) return null;
  const facts: string[] = [];
  if (draft.brand) facts.push(`品牌「${draft.brand}」`);
  if (draft.heroTitle) facts.push(`首屏「${draft.heroTitle}」`);
  if (draft.services?.length) facts.push(`${draft.services.length} 项服务`);
  if (draft.cases?.length) facts.push(`${draft.cases.length} 个案例`);
  if (draft.stats?.length) facts.push(`${draft.stats.length} 个数据亮点`);
  if (draft.process?.length) facts.push(`${draft.process.length} 步流程`);
  if (draft.testimonials?.length) facts.push(`${draft.testimonials.length} 条客户评价`);
  if (draft.summary?.length) facts.push("已整理页面说明");
  return facts.length ? `正在整理蓝图：${facts.join(" · ")}`.slice(0, 220) : null;
}

function draftToSpec(prompt: string, draft: SiteDraft, requestedType?: ProjectType): SiteSpec {
  const projectType = normalizeDraftProjectType(prompt, requestedType ?? draft.projectType);
  return {
    brand: draft.brand,
    city: draft.city,
    industry: draft.industry,
    tagline: draft.tagline,
    heroTitle: draft.heroTitle,
    heroHighlight: draft.heroHighlight,
    heroSubtitle: draft.heroSubtitle,
    primaryCta: draft.primaryCta,
    secondaryCta: draft.secondaryCta,
    phone: draft.phone,
    wechat: draft.wechat,
    email: draft.email,
    address: draft.address,
    services: draft.services.slice(0, 6),
    cases: draft.cases.slice(0, 6),
    stats: draft.stats.slice(0, 4),
    process: draft.process.slice(0, 5),
    testimonials: draft.testimonials.slice(0, 4),
    theme: THEMES[draft.theme] ?? THEMES.warm,
    projectType,
    prompt,
  };
}

function cleanReasoning(value: string | undefined): string | null {
  const text = value?.trim();
  return text ? text.slice(0, 12_000) : null;
}

function summarizeSchemaIssue(error: unknown): string {
  const cause = (error as { cause?: unknown } | null)?.cause;
  const issues = (cause as { cause?: { issues?: unknown } } | null)?.cause?.issues;
  if (!Array.isArray(issues) || issues.length === 0) return "字段不符合模板要求";
  const issue = issues[0] as { code?: string; path?: unknown[]; message?: string; maximum?: number };
  const path = Array.isArray(issue.path) ? issue.path.join(".") : "";
  if (issue.code === "too_big" && typeof issue.maximum === "number") {
    return path ? `${path} 超过 ${issue.maximum} 条上限` : "数组条目超过上限";
  }
  if (issue.code === "invalid_type") return path ? `${path} 类型不符合要求` : "字段类型不符合要求";
  return path ? `${path} 不符合模板要求` : "字段不符合模板要求";
}

export async function generateSite(args: {
  prompt: string;
  projectType?: ProjectType;
  onProgress?: (progress: GenerationProgress) => void | Promise<void>;
}): Promise<GeneratedSite> {
  const candidates = await resolveModelAttempts();
  if (candidates.length === 0) {
    throw new ModelNotConfiguredError("当前没有可用的模型，请在模型设置中填写 API Key 和模型名称。");
  }

  let lastError: unknown = new Error("没有模型返回结果");
  let lastReasoning: string | undefined;
  const failures: string[] = [];
  for (const candidate of candidates) {
    const maxAttempts = 2;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      try {
        let output: SiteDraft | undefined;
        let reasoningText: string | undefined;
        const request = {
          model: candidate.model,
          system: BUILD_SYSTEM_PROMPT,
          prompt: `用户需求：${args.prompt}\n指定项目类型：${args.projectType ?? "根据需求判断"}\n当前年份：2026`,
          temperature: 0.65,
          output: Output.object({ schema: siteDraftSchema }),
        };

        if (args.onProgress) {
          let latestPartial: unknown = null;
          let lastSent = "";
          let progressChain: Promise<void> = Promise.resolve();
          const stream = streamText(request);
          const flushProgress = () => {
            if (!args.onProgress) return;
            const reasoning = cleanReasoning(candidate.getReasoningText?.()) ?? "";
            const detail = describePartialDraft(latestPartial) ?? "";
            const snapshot = `${detail}\u0000${reasoning}`;
            if (snapshot === lastSent) return;
            lastSent = snapshot;
            progressChain = progressChain
              .then(() => args.onProgress?.({ reasoning: reasoning || null, detail: detail || null }))
              .catch(() => {});
          };
          const timer = setInterval(flushProgress, 750);
          try {
            for await (const partial of stream.partialOutputStream) {
              latestPartial = partial;
            }
            output = (await stream.output) as SiteDraft | undefined;
            flushProgress();
          } finally {
            clearInterval(timer);
            await progressChain;
          }
        } else {
          const result = await generateText(request);
          output = result.output;
          reasoningText = result.reasoningText;
        }
        if (!output) throw new Error("模型返回了空结果");
        const spec = draftToSpec(args.prompt, output, args.projectType);
        const files = renderSiteFiles(spec);
        const check = runStaticChecks(files);
        if (!check.ok) throw new Error(`生成结果未通过静态检查：${check.errors.join("；")}`);
        try {
          await assertReactPreviewRenders(files);
        } catch (error) {
          throw new Error(`生成结果无法渲染：${error instanceof Error ? error.message : "页面无法渲染"}`);
        }
        const reasoning = cleanReasoning(candidate.getReasoningText?.() ?? reasoningText);
        const suggestions = [...new Set(output.suggestions.map((item) => item.trim()).filter(Boolean))].slice(0, 3);
        const fallbackSuggestions = ["优化首屏文案", "调整页面配色", "增加常见问题区块"];
        for (const item of fallbackSuggestions) {
          if (suggestions.length >= 3) break;
          if (!suggestions.includes(item)) suggestions.push(item);
        }
        return {
          spec,
          files,
          provider: candidate.name,
          projectName: output.name,
          summary: output.summary.slice(0, 5),
          assistantMessage: output.assistantMessage || `已完成「${output.brand}」首版网站，并生成真实可运行的项目文件。`,
          suggestions,
          reasoning,
        };
      } catch (error) {
        lastError = error;
        lastReasoning = candidate.getReasoningText?.() ?? lastReasoning;
        const label = `我的模型（${candidate.modelId ?? candidate.label ?? candidate.name}）`;
        const reason = error instanceof Error ? error.message.replace(/\s+/g, " ").trim().slice(0, 180) : "未知错误";
        failures.push(`${label}：${reason}`);
        if (NoObjectGeneratedError.isInstance(error) && attempt + 1 < maxAttempts) {
          console.warn(`[atoms] 站点蓝图结构校验失败，自动重试一次：${summarizeSchemaIssue(error)}`);
          continue;
        }
        console.warn(`[atoms] 模型候选 ${candidate.label ?? candidate.modelId ?? candidate.name} 未成功，尝试下一个：${error instanceof Error ? error.message.slice(0, 120) : "未知错误"}`);
        break;
      }
    }
  }

  const message = NoObjectGeneratedError.isInstance(lastError)
    ? `当前模型返回的站点结构都不符合模板要求（${summarizeSchemaIssue(lastError)}），本次没有写入文件。请再试一次，或到模型设置填写自己的 API Key。`
    : modelRequestMessage(
        new Error(failures.join("；")),
        "当前模型没能生成网站。请检查模型设置里的接口地址或模型名后重试。",
      );
  throw new ModelRequestError(message, { reasoning: cleanReasoning(lastReasoning) ?? undefined });
}
