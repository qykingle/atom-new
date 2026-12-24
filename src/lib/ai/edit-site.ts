import { generateText, Output } from "ai";
import { z } from "zod";
import type { FileChange, ProjectFile, ProviderName, SelectedElement } from "@/lib/types";
import { runStaticChecks } from "@/lib/projects/runtime-check";
import { assertReactPreviewRenders } from "@/lib/runtime/react-render-check";
import { normalizeProjectPath } from "@/lib/validation/paths";
import { ModelNotConfiguredError, ModelRequestError, modelRequestMessage, resolveModelAttempts } from "./provider";

const editResponseSchema = z.object({
  summary: z.array(z.string().max(100)).max(6),
  reply: z.string().max(800),
  suggestions: z.array(z.string().max(50)).max(4),
  operations: z.array(z.object({
    path: z.string().max(180),
    type: z.enum(["write", "delete"]),
    content: z.string().max(512 * 1024).nullable(),
    reason: z.string().max(120).nullable(),
  })).max(12),
});

export interface EditProposal {
  provider: ProviderName;
  operations: FileChange[];
  summary: string[];
  reply: string;
  suggestions: string[];
  /** 自动修复预览渲染问题的次数；0 表示模型第一次给出的修改即通过检查。 */
  autoRepairCount: number;
  /** 给界面的检查结论，例如“静态检查与页面渲染通过”。 */
  verification: string;
}

type EditResponse = z.infer<typeof editResponseSchema>;
type EditCandidate = Awaited<ReturnType<typeof resolveModelAttempts>>[number];
const MAX_PREVIEW_REPAIR_ATTEMPTS = 2;

const EDIT_SYSTEM_PROMPT = `你是网站前端工程师。你会收到当前项目的真实文件和用户的中文修改要求。请返回最小必要的一组文件操作。
硬性规则：
1. 必须保留 index.html，不能删除它，不能写入绝对路径、../、.env、node_modules 或未列出的文件类型。
2. 只能修改 HTML/CSS/JS/JSON/MD 等静态文件；不要引入远程脚本、eval、new Function、document.write。
3. 修改必须真实落地到文件，不允许只回复建议。
4. write 操作提供完整文件内容；delete 操作 content 为 null。
5. 保持中文文案与现有视觉体系一致，保留已有功能。
6. 只为完成用户要求所必需的文件返回操作，不要重新生成无关文件。`;

function applyOperations(source: Array<{ path: string; content: string }>, operations: FileChange[]): Array<{ path: string; content: string }> {
  const map = new Map(source.map((file) => [file.path, file.content]));
  for (const operation of operations) {
    const path = normalizeProjectPath(operation.path);
    if (operation.type === "delete") {
      if (path === "index.html") throw new Error("不能删除入口文件 index.html");
      map.delete(path);
      continue;
    }
    if (typeof operation.content !== "string") throw new Error(`文件 ${path} 缺少内容`);
    map.set(path, operation.content);
  }
  return Array.from(map, ([path, content]) => ({ path, content }));
}

function operationsFromOutput(output: EditResponse): FileChange[] {
  return output.operations.map((item) => ({
    path: item.path,
    type: item.type,
    content: item.type === "write" ? item.content ?? "" : undefined,
    reason: item.reason ?? undefined,
  }));
}

function projectContext(files: Array<{ path: string; content: string }>): string {
  return files
    .map((file) => `\n<file path="${file.path}">\n${file.content}\n</file>`)
    .join("\n")
    .slice(0, 120_000);
}

async function requestEditOutput(candidate: EditCandidate, prompt: string): Promise<EditResponse> {
  const { output } = await generateText({
    model: candidate.model,
    system: EDIT_SYSTEM_PROMPT,
    prompt,
    temperature: 0.25,
    ...(candidate.source === "free" ? { maxOutputTokens: 16_000 } : {}),
    output: Output.object({ schema: editResponseSchema }),
  });
  if (!output) throw new Error("模型返回了空结果");
  return output;
}

async function validateEditedFiles(files: Array<{ path: string; content: string }>): Promise<string | null> {
  const check = runStaticChecks(files);
  if (!check.ok) return `修改结果未通过静态检查：${check.errors.join("；")}`;
  try {
    await assertReactPreviewRenders(files);
  } catch (error) {
    return error instanceof Error ? error.message : "页面渲染检查失败";
  }
  return null;
}

function operationsForFinalDiff(
  before: ProjectFile[],
  after: Array<{ path: string; content: string }>,
): FileChange[] {
  const initial = new Map(before.map((file) => [file.path, file.content]));
  const final = new Map(after.map((file) => [file.path, file.content]));
  const operations: FileChange[] = [];
  for (const [path, content] of final) {
    if (initial.get(path) !== content) operations.push({ path, type: "write", content, reason: "最终修改结果" });
  }
  for (const path of initial.keys()) {
    if (!final.has(path)) operations.push({ path, type: "delete", reason: "最终修改结果" });
  }
  return operations;
}

function repairPrompt(input: {
  originalPrompt: string;
  selected: string;
  files: Array<{ path: string; content: string }>;
  failure: string;
  attempt: number;
}): string {
  return `用户原始修改要求：${input.originalPrompt}${input.selected}

你上一次的修改应用后，页面在真实渲染检查中失败了：
${input.failure}

请直接修复这个问题。常见原因是：导入了不存在的组件或导出、把组件写成了占位内容、组件 render 时抛错、页面返回空内容。请检查相关文件并返回实际修复操作，不要只解释。write 操作必须是完整文件内容，并保留用户的原始需求和已完成的内容。
这是第 ${input.attempt}/${MAX_PREVIEW_REPAIR_ATTEMPTS} 次自动修复。

当前项目文件（包含上一次失败的修改）：
${projectContext(input.files)}`;
}

export async function editSiteWithModel(args: {
  files: ProjectFile[];
  prompt: string;
  selectedElement?: SelectedElement | null;
}): Promise<EditProposal> {
  const candidates = await resolveModelAttempts();
  if (candidates.length === 0) {
    throw new ModelNotConfiguredError("当前没有可用的免费模型，请在模型设置中填写 API Key。");
  }
  const selected = args.selectedElement
    ? `\n用户在预览中选中的元素：${JSON.stringify(args.selectedElement)}。如果用户说“这里/这个按钮/这个区块”，优先修改该元素对应的内容或样式。`
    : "";
  const usesReact = args.files.some((file) => file.path === "src/main.tsx");
  const basePrompt = `用户修改要求：${args.prompt}${selected}\n\n当前项目文件：${projectContext(args.files)}`;

  let lastError: unknown = new Error("没有模型返回结果");
  for (const candidate of candidates) {
    try {
      const first = await requestEditOutput(candidate, basePrompt);
      const firstOperations = operationsFromOutput(first);
      if (firstOperations.length === 0) {
        return {
          provider: candidate.name,
          operations: [],
          summary: first.summary,
          reply: first.reply || "模型没有返回文件修改，原项目保持不变。可以换一种更具体的说法再试。",
          suggestions: first.suggestions,
          autoRepairCount: 0,
          verification: "未修改文件",
        };
      }

      let working = applyOperations(args.files, firstOperations);
      let failure = await validateEditedFiles(working);
      let repairCount = 0;
      const summaries = [...first.summary];
      let reply = first.reply;
      let suggestions = first.suggestions;

      while (failure && repairCount < MAX_PREVIEW_REPAIR_ATTEMPTS) {
        repairCount += 1;
        const repaired = await requestEditOutput(
          candidate,
          repairPrompt({
            originalPrompt: args.prompt,
            selected,
            files: working,
            failure,
            attempt: repairCount,
          }),
        );
        const repairOperations = operationsFromOutput(repaired);
        if (repairOperations.length === 0) {
          failure = `第 ${repairCount} 次自动修复没有返回文件操作`;
          continue;
        }
        working = applyOperations(working, repairOperations);
        failure = await validateEditedFiles(working);
        summaries.push(...repaired.summary);
        if (!failure) {
          if (repaired.reply) reply = repaired.reply;
          if (repaired.suggestions.length > 0) suggestions = repaired.suggestions;
        }
      }

      if (failure) {
        throw new Error(`修改后页面无法正常渲染；自动修复 ${repairCount} 次后仍未通过：${failure}`);
      }

      const operations = operationsForFinalDiff(args.files, working);
      const summary = Array.from(
        new Set(repairCount > 0 ? ["自动修复预览渲染问题", ...summaries] : summaries),
      ).slice(0, 6);
      if (operations.length === 0) {
        if (repairCount === 0) throw new Error("模型没有产生任何文件变化");
        return {
          provider: candidate.name,
          operations: [],
          summary: summary.length ? summary : ["自动修复预览渲染问题"],
          reply: "这次修改会让页面无法正常渲染，已自动修复并回退到修改前的内容。",
          suggestions,
          autoRepairCount: repairCount,
          verification: `自动修复 ${repairCount} 次后已恢复修改前内容`,
        };
      }
      const baseReply = reply || "已完成本次修改，预览已更新。";
      return {
        provider: candidate.name,
        operations,
        summary: summary.length ? summary : ["根据要求修改项目文件"],
        reply:
          repairCount > 0
            ? `${baseReply}\n\n检测到修改后页面无法渲染，已自动修复并通过页面渲染检查。`
            : baseReply,
        suggestions,
        autoRepairCount: repairCount,
        verification:
          repairCount > 0
            ? `自动修复 ${repairCount} 次后通过页面渲染检查`
            : usesReact
              ? "静态检查与页面渲染通过"
              : "静态检查通过",
      };
    } catch (error) {
      lastError = error;
      console.warn(`[atoms] 修改请求的模型候选 ${candidate.label ?? candidate.modelId ?? candidate.name} 未成功，尝试下一个：${error instanceof Error ? error.message.slice(0, 120) : "未知错误"}`);
    }
  }
  throw new ModelRequestError(modelRequestMessage(lastError, "所有可用模型都未能完成修改，原项目保持不变。请稍后再试，或到模型设置填写自己的 API Key。"));
}
