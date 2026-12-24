import { generateText, Output } from "ai";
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
3. company_site 至少 3 个服务、3 个案例、3 条客户评价；landing_page 至少 3 个数据亮点、3 个流程；web_app 至少 3 个数据标签。
4. 不要输出 HTML、Markdown 或代码块，只输出结构化字段。`;

export interface GeneratedSite {
  spec: SiteSpec;
  files: Array<{ path: string; content: string }>;
  provider: "openai" | "gateway";
  projectName: string;
  summary: string[];
  assistantMessage: string;
  suggestions: string[];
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
    services: draft.services,
    cases: draft.cases,
    stats: draft.stats,
    process: draft.process,
    testimonials: draft.testimonials,
    theme: THEMES[draft.theme] ?? THEMES.warm,
    projectType,
    prompt,
  };
}

export async function generateSite(args: { prompt: string; projectType?: ProjectType }): Promise<GeneratedSite> {
  const resolved = await resolveProvider();
  try {
    const { output } = await generateText({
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
    return {
      spec,
      files,
      provider: resolved.name,
      projectName: output.name,
      summary: output.summary.length ? output.summary : [output.description],
      assistantMessage: output.assistantMessage || `已完成「${output.brand}」首版网站，并生成真实可运行的项目文件。`,
      suggestions: output.suggestions.length ? output.suggestions : ["优化首屏文案", "调整页面配色", "增加常见问题区块"],
    };
  } catch (error) {
    throw new ModelRequestError(modelRequestMessage(error, "模型生成网站失败，未创建项目。请到设置检查模型配置后重试。"));
  }
}
