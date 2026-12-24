import { generateText, Output } from "ai";
import { z } from "zod";
import type { FileChange, ProjectFile, ProviderName, SelectedElement } from "@/lib/types";
import { runStaticChecks } from "@/lib/projects/runtime-check";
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
}

const EDIT_SYSTEM_PROMPT = `你是网站前端工程师。你会收到当前项目的真实文件和用户的中文修改要求。请返回最小必要的一组文件操作。
硬性规则：
1. 必须保留 index.html，不能删除它，不能写入绝对路径、../、.env、node_modules 或未列出的文件类型。
2. 只能修改 HTML/CSS/JS/JSON/MD 等静态文件；不要引入远程脚本、eval、new Function、document.write。
3. 修改必须真实落地到文件，不允许只回复建议。
4. write 操作提供完整文件内容；delete 操作 content 为 null。
5. 保持中文文案与现有视觉体系一致，保留已有功能。
6. 只为完成用户要求所必需的文件返回操作，不要重新生成无关文件。`;

function applyOperations(source: ProjectFile[], operations: FileChange[]): Array<{ path: string; content: string }> {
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

export async function editSiteWithModel(args: {
  files: ProjectFile[];
  prompt: string;
  selectedElement?: SelectedElement | null;
}): Promise<EditProposal> {
  const candidates = await resolveModelAttempts();
  if (candidates.length === 0) {
    throw new ModelNotConfiguredError("当前没有可用的免费模型，请在模型设置中填写 API Key。");
  }
  const fileContext = args.files
    .map((file) => `\n<file path="${file.path}">\n${file.content}\n</file>`)
    .join("\n")
    .slice(0, 120_000);
  const selected = args.selectedElement
    ? `\n用户在预览中选中的元素：${JSON.stringify(args.selectedElement)}。如果用户说“这里/这个按钮/这个区块”，优先修改该元素对应的内容或样式。`
    : "";

  let lastError: unknown = new Error("没有模型返回结果");
  for (const candidate of candidates) {
    try {
      const { output } = await generateText({
      model: candidate.model,
      system: EDIT_SYSTEM_PROMPT,
      prompt: `用户修改要求：${args.prompt}${selected}\n\n当前项目文件：${fileContext}`,
      temperature: 0.25,
      ...(candidate.source === "free" ? { maxOutputTokens: 16_000 } : {}),
      output: Output.object({ schema: editResponseSchema }),
    });
    if (!output) throw new Error("模型返回了空结果");
    const operations: FileChange[] = output.operations.map((item) => ({
      path: item.path,
      type: item.type,
      content: item.type === "write" ? item.content ?? "" : undefined,
      reason: item.reason ?? undefined,
    }));
    if (operations.length === 0) {
      return {
        provider: candidate.name,
        operations,
        summary: output.summary,
        reply: output.reply || "模型没有返回文件修改，原项目保持不变。可以换一种更具体的说法再试。",
        suggestions: output.suggestions,
      };
    }
    const next = applyOperations(args.files, operations);
    const check = runStaticChecks(next);
    if (!check.ok) throw new Error(`修改结果未通过静态检查：${check.errors.join("；")}`);
    const before = new Map(args.files.map((file) => [file.path, file.content]));
    const after = new Map(next.map((file) => [file.path, file.content]));
    const changed = next.filter((file) => before.get(file.path) !== file.content).map((file) => file.path);
    for (const path of before.keys()) if (!after.has(path)) changed.push(path);
    if (changed.length === 0) throw new Error("模型没有产生任何文件变化");
    return {
      provider: candidate.name,
      operations,
      summary: output.summary.length ? output.summary : ["根据要求修改项目文件"],
      reply: output.reply || "已完成本次修改，预览已更新。",
      suggestions: output.suggestions,
    };
    } catch (error) {
      lastError = error;
      console.warn(`[atoms] 修改请求的模型候选 ${candidate.label ?? candidate.modelId ?? candidate.name} 未成功，尝试下一个：${error instanceof Error ? error.message.slice(0, 120) : "未知错误"}`);
    }
  }
  throw new ModelRequestError(modelRequestMessage(lastError, "所有可用模型都未能完成修改，原项目保持不变。请稍后再试，或到模型设置填写自己的 API Key。"));
}
