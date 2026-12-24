import { generateText, Output } from "ai";
import { z } from "zod";
import type { CreativeKind, ProjectType } from "@/lib/types";
import { resolveModelAttempts } from "./provider";

const requirementAnalysisSchema = z.object({
  problem: z.string().max(300),
  requirements: z.array(z.string().max(160)).min(2).max(6),
  recommendedMode: z.enum(["template", "freeform"]),
  projectType: z.enum(["company_site", "landing_page", "web_app"]),
  creativeKind: z.enum(["website", "app", "game", "slides", "other"]),
  designNotes: z.string().max(400).default(""),
});

export type RequirementAnalysis = z.infer<typeof requirementAnalysisSchema>;

const REQUIREMENT_ANALYSIS_PROMPT = `你是产品需求分析师。在动手生成页面之前，先分析用户真正要解决的问题，再从问题本身推导需求；不要套用现成的企业官网、活动落地页或任务看板栏目。

输出要求：
- problem：用自己的话说清用户真正要做什么（不超过 80 字）。
- requirements：只列最核心的 3-4 条必须满足的具体需求，优先核心内容与交互，不要把可选的装饰性或补充性内容都列进去。例如“类似百度的搜索首页”必须围绕搜索框、搜索按钮、搜索频道/入口、热搜或快捷搜索等来写，不能改成任务看板。
- recommendedMode：只有确实是标准企业官网、活动落地页，或标准“任务看板 / 待办列表”时才选 template。只要需要专门的信息架构、搜索、内容浏览、社区、作品集、数据面板、工具或其他自定义交互，都必须选 freeform。
- projectType：template 时填 company_site / landing_page / web_app 之一；freeform 一般填 web_app。
- creativeKind：freeform 时按作品类型填 app / game / slides / website / other；template 时填 website。
- designNotes：一句简短的视觉与交互方向。
- 不要因为系统初判为 web_app 就认定它是任务看板：现有 web_app 模板只覆盖任务看板，搜索首页、门户、导航、数据工具等要选 freeform。
- 如果用户已经明确选择网页幻灯片 / 网页游戏 / 互动工具，必须对应 slides / game / app 并使用 freeform。`;

export async function analyzeGenerationRequirements(input: {
  prompt: string;
  projectType?: ProjectType;
  creativeKind?: CreativeKind;
}): Promise<RequirementAnalysis> {
  const attempts = await resolveModelAttempts();
  const candidate = attempts[0];
  if (!candidate) throw new Error("没有可用模型，无法进行需求分析。");
  const context = [
    `用户原始需求：${input.prompt}`,
    input.projectType ? `系统初判项目类型：${input.projectType}` : "系统初判项目类型：未确定",
    input.creativeKind ? `系统初判创作类型：${input.creativeKind}` : "系统初判创作类型：未确定",
  ].join("\n");
  const { output } = await generateText({
    model: candidate.model,
    system: REQUIREMENT_ANALYSIS_PROMPT,
    prompt: context,
    temperature: 0.2,
    maxRetries: 0,
    maxOutputTokens: 4_000,
    abortSignal: AbortSignal.timeout(25_000),
    output: Output.object({ schema: requirementAnalysisSchema }),
  });
  if (!output) throw new Error("需求分析没有返回有效结果");
  // 功能优先：只把最核心的 4 条需求带进生成，避免一次生成被拖得过长。
  return { ...output, requirements: output.requirements.slice(0, 4) };
}
