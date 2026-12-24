import { generateText, NoObjectGeneratedError, Output } from "ai";
import type { ProjectType } from "@/lib/types";
import type { SiteSpec } from "@/lib/projects/content";
import { THEMES } from "@/lib/projects/theme";
import { renderSiteFiles } from "@/lib/projects/templates";
import { runStaticChecks } from "@/lib/projects/runtime-check";
import { ModelRequestError, modelRequestMessage, resolveProvider } from "./provider";
import { normalizeDraftProjectType, siteDraftSchema, type SiteDraft } from "./site-plan";

const BUILD_SYSTEM_PROMPT = `你是一名资深中文品牌与网站策划。请根据用户需求输出结构化站点蓝图，供确定性渲染器生成真实可运行的 HTML/CSS/JS 项目。
要求：
1. 所有文案使用自然、具体、克制的中文，不要空泛套话，不要出现“Lorem ipsum”。
2. 必须符合用户指定行业、城市、品牌、活动和项目类型；没有提到的信息自行合理补全。
3. 数组长度是硬性上限：services 和 cases 各最多 6 条，stats 最多 4 条，process 最多 5 条，testimonials 最多 4 条，summary 最多 5 条，suggestions 最多 4 条。company_site 至少 3 个服务、3 个案例、3 条客户评价；landing_page 至少 3 个数据亮点、3 个流程；web_app 至少 3 个数据标签。
4. 不要输出 HTML、Markdown 或代码块，只输出结构化字段。`;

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

export async function generateSite(args: { prompt: string; projectType?: ProjectType }): Promise<GeneratedSite> {
  const resolved = await resolveProvider();
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const { output, reasoningText } = await generateText({
        model: resolved.model,
        system: BUILD_SYSTEM_PROMPT,
        prompt: `用户需求：${args.prompt}\n指定项目类型：${args.projectType ?? "根据需求判断"}\n当前年份：2026`,
        temperature: 0.65,
        output: Output.object({ schema: siteDraftSchema }),
      });
      if (!output) throw new Error("模型返回了空结果");
      const spec = draftToSpec(args.prompt, output, args.projectType);
      const files = renderSiteFiles(spec);
      const check = runStaticChecks(files);
      if (!check.ok) throw new Error(`生成结果未通过静态检查：${check.errors.join("；")}`);
      const reasoning = cleanReasoning(resolved.getReasoningText?.() ?? reasoningText);
      const suggestions = output.suggestions.slice(0, 4);
      return {
        spec,
        files,
        provider: resolved.name,
        projectName: output.name,
        summary: output.summary.slice(0, 5),
        assistantMessage: output.assistantMessage || `已完成「${output.brand}」首版网站，并生成真实可运行的项目文件。`,
        suggestions: suggestions.length ? suggestions : ["优化首屏文案", "调整页面配色", "增加常见问题区块"],
        reasoning,
      };
    } catch (error) {
      if (attempt === 0 && NoObjectGeneratedError.isInstance(error)) {
        console.warn(`[atoms] 站点蓝图结构校验失败，自动重试一次：${summarizeSchemaIssue(error)}`);
        continue;
      }
      const message = NoObjectGeneratedError.isInstance(error)
        ? `模型返回的站点结构不符合模板要求（${summarizeSchemaIssue(error)}），本次没有写入文件，请再试一次。`
        : modelRequestMessage(error, "模型生成网站失败。请到设置检查模型配置后重试。");
      throw new ModelRequestError(message, { reasoning: cleanReasoning(resolved.getReasoningText?.() ?? undefined) ?? undefined });
    }
  }
  throw new ModelRequestError("模型生成网站失败。请再试一次。");
}
