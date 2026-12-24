import type { CreativeKind, ProjectFile, ProviderName } from "@/lib/types";
import { validateProjectFiles } from "@/lib/validation/paths";
import { renderFreeformScaffold } from "@/lib/projects/react-templates";
import { applyFileOperations, editSiteWithModel, type EditReasoningUpdate, type EditStagePhase } from "./edit-site";

export interface GeneratedFreeform {
  files: Array<{ path: string; content: string }>;
  provider: ProviderName;
  summary: string[];
  assistantMessage: string;
  suggestions: string[];
  description: string;
  reasoning: string | null;
}

const KIND_LABEL: Record<CreativeKind, string> = {
  website: "网页",
  app: "互动工具",
  game: "网页游戏",
  slides: "网页幻灯片",
  other: "自由作品",
};

const KIND_HINT: Record<CreativeKind, string> = {
  website: "实现一个有明确交互与独特视觉的网页作品，不要退回通用公司官网版式。",
  app: "实现一个用户可以直接使用、状态完整、有反馈的互动工具。",
  game: "做成一个直接可以玩的完整小游戏：有开始、计分或胜负、重开、键盘或指针操作，并做好移动端触摸适配。",
  slides: "做网页幻灯片：页数严格遵循用户明确要求（例如用户说 4 页就刚好 4 页，不得擅自改成 6 或 8 页）；用户没指定时才默认做 6-8 页。整屏构图、左右键或点击翻页、页码或进度，并有全屏/演示入口。不要使用外部幻灯片依赖。",
  other: "围绕用户需求实现一个完整可运行、可互动的网页作品，自由决定页面结构，不要套固定官网模板。",
};

export async function generateFreeformSite(input: {
  prompt: string;
  name: string;
  kind: CreativeKind;
  onProgress?: (message: string, phase?: EditStagePhase) => void | Promise<void>;
  onReasoning?: (update: EditReasoningUpdate) => void | Promise<void>;
}): Promise<GeneratedFreeform> {
  const scaffold = renderFreeformScaffold({ name: input.name, prompt: input.prompt, kind: input.kind });
  const validated = validateProjectFiles(scaffold);
  if (validated.errors.length > 0) throw new Error(validated.errors.join("；"));
  const now = new Date().toISOString();
  const initialFiles: ProjectFile[] = validated.files.map((file) => ({
    ...file,
    source: "system",
    updatedAt: now,
  }));

  const creationPrompt = `${input.prompt}

[创作类型：${KIND_LABEL[input.kind] ?? "自由作品"}]
${KIND_HINT[input.kind] ?? KIND_HINT.other}
这是一个从零开始的新项目，当前文件只是最小脚手架，不是要保留的模板。请自行决策视觉与信息结构并完整实现，不要只修改文案或保留占位页；不要向用户追问。`;

  const proposal = await editSiteWithModel({
    files: initialFiles,
    prompt: creationPrompt,
    intent: "create",
    onStage: input.onProgress,
    onReasoning: input.onReasoning,
  });
  if (proposal.operations.length === 0) {
    throw new Error("模型没有提交可用的网页文件，本次没有生成作品。请换一种更明确的需求再试。");
  }

  const files = applyFileOperations(initialFiles, proposal.operations);
  return {
    files,
    provider: proposal.provider,
    summary: proposal.summary,
    assistantMessage: proposal.reply,
    suggestions: proposal.suggestions,
    description: proposal.summary[0] ?? `按需求自由生成的${KIND_LABEL[input.kind] ?? "网页作品"}`,
    reasoning: null,
  };
}
