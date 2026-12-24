import { generateText, Output } from "ai";
import { z } from "zod";
import type { FileChange, ProjectFile, ProviderName, SelectedElement } from "@/lib/types";
import { runStaticChecks } from "@/lib/projects/runtime-check";
import { normalizeProjectPath } from "@/lib/validation/paths";
import { resolveProvider, type ProviderChoice } from "./provider";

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
  usedFallback: boolean;
  fallbackNote?: string;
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
      if (path === "index.html") throw new Error("cannot_delete_index");
      map.delete(path);
      continue;
    }
    if (typeof operation.content !== "string") throw new Error(`missing_content:${path}`);
    map.set(path, operation.content);
  }
  return Array.from(map, ([path, content]) => ({ path, content }));
}

export async function editSiteWithModel(args: {
  files: ProjectFile[];
  prompt: string;
  provider?: ProviderChoice;
  selectedElement?: SelectedElement | null;
}): Promise<EditProposal> {
  const resolved = resolveProvider(args.provider);
  if (resolved.name === "mock" || !resolved.model) {
    return { provider: "mock", operations: [], summary: [], reply: "", suggestions: [], usedFallback: false };
  }

  const fileContext = args.files
    .filter((file) => ["index.html", "styles/theme.css", "styles/main.css", "scripts/main.js", "site.json"].includes(file.path))
    .map((file) => `\n<file path="${file.path}">\n${file.content}\n</file>`)
    .join("\n")
    .slice(0, 120_000);
  const selected = args.selectedElement
    ? `\n用户在预览中选中的元素：${JSON.stringify(args.selectedElement)}。如果用户说“这里/这个按钮/这个区块”，优先修改该元素对应的内容或样式。`
    : "";

  try {
    const { output } = await generateText({
      model: resolved.model,
      system: EDIT_SYSTEM_PROMPT,
      prompt: `用户修改要求：${args.prompt}${selected}\n\n当前项目文件：${fileContext}`,
      temperature: 0.25,
      output: Output.object({ schema: editResponseSchema }),
    });
    if (!output || output.operations.length === 0) throw new Error("no_operations");
    const operations: FileChange[] = output.operations.map((item) => ({
      path: item.path,
      type: item.type,
      content: item.type === "write" ? item.content ?? "" : undefined,
      reason: item.reason ?? undefined,
    }));
    const next = applyOperations(args.files, operations);
    const check = runStaticChecks(next);
    if (!check.ok) throw new Error(`validation_failed:${check.errors.join(";")}`);
    const before = new Map(args.files.map((file) => [file.path, file.content]));
    const after = new Map(next.map((file) => [file.path, file.content]));
    const changed = next.filter((file) => before.get(file.path) !== file.content).map((file) => file.path);
    for (const path of before.keys()) if (!after.has(path)) changed.push(path);
    if (changed.length === 0) throw new Error("no_file_changes");
    return {
      provider: resolved.name,
      operations,
      summary: output.summary.length ? output.summary : ["根据要求修改项目文件"],
      reply: output.reply || "已完成本次修改，预览已更新。",
      suggestions: output.suggestions,
      usedFallback: false,
    };
  } catch {
    return {
      provider: "mock",
      operations: [],
      summary: [],
      reply: "",
      suggestions: [],
      usedFallback: true,
      fallbackNote: "真实模型请求失败或修改未通过校验，旧项目保持不变，已切换确定性引擎处理",
    };
  }
}
