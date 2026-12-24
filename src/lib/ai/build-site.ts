import { generateText, Output } from "ai";
import type { ProjectType, ProviderName } from "@/lib/types";
import { buildSiteSpec, inferProjectType, type SiteSpec } from "@/lib/projects/content";
import { THEMES } from "@/lib/projects/theme";
import { renderSiteFiles } from "@/lib/projects/templates";
import { runStaticChecks } from "@/lib/projects/runtime-check";
import { resolveProvider, type ProviderChoice } from "./provider";
import { normalizeDraftProjectType, siteDraftSchema } from "./site-plan";

const BUILD_SYSTEM_PROMPT = `你是一名资深中文品牌与网站策划。请根据用户需求输出结构化站点蓝图，供确定性渲染器生成真实可运行的 HTML/CSS/JS 项目。
要求：
1. 所有文案使用自然、具体、克制的中文，不要空泛套话，不要出现“Lorem ipsum”。
2. 必须符合用户指定行业、城市、品牌、活动和项目类型；没有提到的信息自行合理补全。
3. company_site 至少 3 个服务、3 个案例、3 条客户评价；landing_page 至少 3 个数据亮点、3 个流程；web_app 至少 3 个数据标签。
4. 不要输出 HTML、Markdown 或代码块，只输出结构化字段。`;

export interface GeneratedSite {
  spec: SiteSpec;
  files: Array<{ path: string; content: string }>;
  provider: ProviderName;
  projectName: string;
  summary: string[];
  assistantMessage: string;
  suggestions: string[];
  fallbackUsed: boolean;
  fallbackNote?: string;
}

function mergeDraftIntoSpec(prompt: string, draft: ReturnType<typeof siteDraftSchema.parse>, requestedType?: ProjectType): SiteSpec {
  const base = buildSiteSpec(prompt);
  const projectType = requestedType === "web_app" || inferProjectType(prompt) === "web_app"
    ? "web_app"
    : normalizeDraftProjectType(prompt, requestedType ?? draft.projectType);
  return {
    ...base,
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
    services: draft.services.length ? draft.services : base.services,
    cases: draft.cases.length ? draft.cases : base.cases,
    stats: draft.stats.length ? draft.stats : base.stats,
    process: draft.process.length ? draft.process : base.process,
    testimonials: draft.testimonials.length ? draft.testimonials : base.testimonials,
    theme: THEMES[draft.theme] ?? base.theme,
    projectType,
    prompt,
  };
}

function deterministicSite(prompt: string, requestedType?: ProjectType): Omit<GeneratedSite, "provider" | "fallbackUsed"> {
  const spec = buildSiteSpec(prompt);
  if (requestedType) spec.projectType = requestedType;
  const files = renderSiteFiles(spec);
  return {
    spec,
    files,
    projectName: spec.brand,
    summary: [
      `按「${spec.industry}」行业与「${spec.theme.label}」主题生成完整首版`,
      "生成 HTML、CSS、JavaScript 与可读项目说明",
      "完成移动端响应式、交互与基础 SEO 检查",
    ],
    assistantMessage: `已完成「${spec.brand}」首版网站。\n\n我根据你的需求生成了真实可运行的多文件项目，包含清晰的信息架构、响应式样式与基础交互。现在你可以直接在预览区查看，也可以继续用中文提出修改。`,
    suggestions: ["把首页背景改成米白色", "把主按钮改成深棕色", "增加客户评价区块", "让页面更有高级感"],
  };
}

export async function generateSite(args: { prompt: string; provider?: ProviderChoice; projectType?: ProjectType }): Promise<GeneratedSite> {
  const resolved = resolveProvider(args.provider);
  if (resolved.name === "mock" || !resolved.model) {
    const site = deterministicSite(args.prompt, args.projectType);
    return {
      ...site,
      provider: "mock",
      fallbackUsed: resolved.requested !== "mock" && resolved.requested !== "auto",
      fallbackNote: resolved.note,
    };
  }

  try {
    const { output } = await generateText({
      model: resolved.model,
      system: BUILD_SYSTEM_PROMPT,
      prompt: `用户需求：${args.prompt}\n指定项目类型：${args.projectType ?? "根据需求判断"}\n当前年份：2026`,
      temperature: 0.65,
      output: Output.object({ schema: siteDraftSchema }),
    });
    if (!output) throw new Error("empty_output");
    const spec = mergeDraftIntoSpec(args.prompt, output, args.projectType);
    const files = renderSiteFiles(spec);
    const check = runStaticChecks(files);
    if (!check.ok) throw new Error("invalid_generated_site");
    return {
      spec,
      files,
      provider: resolved.name,
      projectName: output.name,
      summary: output.summary.length ? output.summary : [output.description],
      assistantMessage: output.assistantMessage || `已完成「${output.brand}」首版网站，并生成真实可运行的项目文件。`,
      suggestions: output.suggestions.length ? output.suggestions : ["优化首屏文案", "调整页面配色", "增加常见问题区块"],
      fallbackUsed: false,
    };
  } catch {
    const site = deterministicSite(args.prompt, args.projectType);
    return {
      ...site,
      provider: "mock",
      fallbackUsed: true,
      fallbackNote: "真实模型请求失败或输出未通过校验，已自动切换到确定性 Mock 引擎，项目内容保持可用",
    };
  }
}
