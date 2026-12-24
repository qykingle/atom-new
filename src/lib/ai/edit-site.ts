import { generateText, NoObjectGeneratedError, Output, streamText } from "ai";
import { z } from "zod";
import type { FileChange, ProjectFile, ProviderName, SelectedElement } from "@/lib/types";
import { runStaticChecks } from "@/lib/projects/runtime-check";
import { assertReactPreviewRenders } from "@/lib/runtime/react-render-check";
import { normalizeProjectPath } from "@/lib/validation/paths";
import { ModelNotConfiguredError, ModelRequestError, modelRequestMessage, resolveModelAttempts } from "./provider";

const editResponseSchema = z.object({
  summary: z.array(z.string().max(100)).max(6).default([]),
  reply: z.string().max(800).default(""),
  suggestions: z.array(z.string().max(50)).max(4).default([]),
  operations: z.array(z.object({
    path: z.string().max(180),
    type: z.enum(["write", "delete"]),
    content: z.string().max(512 * 1024).nullable().optional(),
    reason: z.string().max(120).nullable().optional(),
  })).max(12),
});

export interface EditReasoningUpdate {
  text: string;
  startNew?: boolean;
  label?: string;
}

export type EditStagePhase = "plan" | "write" | "verify";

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
const MAX_PREVIEW_REPAIR_ATTEMPTS = 1;
const MODEL_REQUEST_TIMEOUT_MS = 90_000;
const configuredGenerationBudget = Number(process.env.ATOMS_GENERATION_BUDGET_MS);
// Vercel Hobby 等套餐的单个函数硬上限通常是 300 秒，必须在被平台强杀前主动结束并报错。
const TOTAL_GENERATION_BUDGET_MS =
  Number.isFinite(configuredGenerationBudget) && configuredGenerationBudget >= 30_000
    ? configuredGenerationBudget
    : process.env.VERCEL === "1"
      ? 250_000
      : 600_000;
const MAX_EDIT_OUTPUT_TOKENS = 32_000;

const EDIT_SYSTEM_PROMPT = `你是网站前端工程师。你会收到当前项目的真实文件和用户的中文修改要求。请返回最小必要的一组文件操作。
硬性规则：
1. 必须保留 index.html，不能删除它，不能写入绝对路径、../、.env、node_modules 或未列出的文件类型。
2. 只能修改 HTML/CSS/JS/JSON/MD 等静态文件；不要引入远程脚本、eval、new Function、document.write。
3. 修改必须真实落地到文件，不允许只回复建议。
4. write 操作提供完整文件内容；delete 操作 content 为 null。
5. 保持中文文案与现有视觉体系一致，保留已有功能。
6. 只为完成用户要求所必需的文件返回操作，不要重新生成无关文件。
7. 功能实现优先：先保证要求的行为完整可用，不要写多余装饰、复杂动画或无关代码。
8. 思考要简短：最多列 3 条关键决定就立即返回最终 JSON，不要反复推翻或预写完整代码；不要超过约 1000 字。
9. suggestions 必须给出恰好 3 条基于本次修改结果的继续修改建议，具体、可执行、每条不超过 50 字；不要和刚完成的修改重复，不要空泛。`;

const CREATIVE_SYSTEM_PROMPT = `你是资深创意前端工程师。这是一个从零开始的新项目：当前文件只是最小脚手架，不是要沿用的模板。请严格按照用户的创作需求，自由设计并实现一个完整可运行的 React 19 + Vite + Mantine 网页作品。
硬性规则：
1. 只改写 src/App.tsx 和 src/styles.css；必须保留 index.html、package.json、vite.config.ts、tsconfig.json、src/main.tsx、src/theme.ts 不变。不要新建其他 .tsx/.ts 组件或数据文件；所有子组件、数据、工具函数都写在 src/App.tsx 内。
2. 只能使用已安装的依赖：react、react-dom、@mantine/core、@mantine/hooks、lucide-react。不要新增依赖，不要引用远程字体、图片、脚本或外部接口。
3. src/App.tsx 必须完整包含 export default function App() { ... } 的整个实现；不能只写 import 或注释占位，不能只写一个空壳。所有 import 的组件、函数、图标都必须真实存在于已安装的包中，不要虚构 hook（例如 useFullscreen）。
4. write 操作必须提供完整文件内容。只需要返回 src/App.tsx 与 src/styles.css 的完整文件（最多 2 个 write 操作）。不要只给代码片段；不要只改文案或保留占位页。
5. 页面必须在首屏直接呈现可操作、可阅读的核心内容，中文界面；不要显示“正在生成”之类的占位文案，也不要用 alert 代替主界面。
6. 网页游戏 / 互动工具：用 React state / effects 实现完整交互、计分或状态处理，并清理事件监听与定时器。不要用 localStorage / sessionStorage，它们会在沙盒预览里被拦截。
7. 网页幻灯片：页数必须严格遵守用户明确要求，用户说 4 页就做 4 页、说 8 页就做 8 页，不能擅自改数量；用户没指定页数时才默认做 6-8 页。支持左右方向键 / 点击 / 空格翻页、页码或进度，以及全屏或演示模式入口；使用整屏构图，不要做成普通文章页。
8. 功能实现优先：先保证用户要求的核心内容、操作和状态完整可运行，再考虑视觉装饰；不要堆叠大量装饰性 CSS、复杂动画或重复代码，避免无关的额外区块。
9. 保持一致、精致的视觉风格，并同时照顾移动端与桌面端。写完 TSX 后自己核对标签闭合、括号、import 与 export。
10. 思考要简短：最多列 5 条关键决定就立即开始输出。最终响应必须是一个完整、合法的 JSON 对象：从 { 开始到 } 结束，不要 Markdown 代码围栏，不要解释文字，不要省略字段。若内容放不下，先删装饰和可选内容，保留核心功能。
11. suggestions 必须给出恰好 3 条基于这个作品和实现结果的继续修改建议，具体、可执行、每条不超过 50 字；不要空泛。`;


function withThreeSuggestions(suggestions: string[], intent: "create" | "edit"): string[] {
  const cleaned = [...new Set(suggestions.map((item) => item.trim()).filter(Boolean))].slice(0, 3);
  const fallback = intent === "create"
    ? ["调整整体配色和字体风格", "优化移动端适配", "继续补充页面内容和细节"]
    : ["微调本次修改区域的文案", "调整配色或排版细节", "继续补充相关交互与内容"];
  for (const item of fallback) {
    if (cleaned.length >= 3) break;
    if (!cleaned.includes(item)) cleaned.push(item);
  }
  return cleaned.slice(0, 3);
}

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

export function applyFileOperations(
  source: Array<{ path: string; content: string }>,
  operations: FileChange[],
): Array<{ path: string; content: string }> {
  return applyOperations(source, operations);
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

class ModelTimeoutError extends Error {}

/** 从流式收到的 JSON 文本里找出当前操作正在写的文件（未闭合字段不会误报）。 */
function latestOperationPath(text: string): string | null {
  const operationsAt = text.indexOf('"operations"');
  const region = operationsAt >= 0 ? text.slice(operationsAt) : text;
  const pattern = /(?:^|[^\\])"path"\s*:\s*"((?:\\.|[^"\\])*)"/g;
  let match: RegExpExecArray | null;
  let last: string | null = null;
  while ((match = pattern.exec(region))) last = match[1];
  if (!last) return null;
  try {
    return JSON.parse(`"${last}"`) as string;
  } catch {
    return last;
  }
}

async function requestEditOutput(
  candidate: EditCandidate,
  prompt: string,
  systemPrompt: string,
  deadline: number,
  onReasoning?: (text: string) => void | Promise<void>,
  onWriting?: (chars: number, path?: string | null) => void | Promise<void>,
): Promise<EditResponse> {
  const remaining = deadline - Date.now();
  if (remaining <= 500) throw new Error("模型调用超出时间预算");
  const request = {
    model: candidate.model,
    system: systemPrompt,
    prompt,
    temperature: 0.25,
    maxRetries: 0,
    maxOutputTokens: MAX_EDIT_OUTPUT_TOKENS,
    output: Output.object({ schema: editResponseSchema }),
  };
  if (!onReasoning) {
    const { output } = await generateText({
      ...request,
      abortSignal: AbortSignal.timeout(Math.min(MODEL_REQUEST_TIMEOUT_MS, remaining)),
    });
    if (!output) throw new Error("模型返回了空结果");
    return output;
  }

  // 流式路径：SDK 能读到的 reasoning-delta 与原始 SSE 里的 reasoning 都接进来。
  const rawReasoningOffset = candidate.getReasoningText?.()?.length ?? 0;
  let rawReasoningLength = rawReasoningOffset;
  let sdkReasoning = "";
  let lastSent = "";
  let codeChars = 0;
  let outputText = "";
  let lastReportedCode = "";
  let progressChain: Promise<void> = Promise.resolve();
  const flush = () => {
    const rawFull = candidate.getReasoningText?.() ?? "";
    if (rawFull.length > rawReasoningLength) {
      // DeepSeek 等兼容接口的 reasoning_content 可能不会进入 AI SDK 的 fullStream，
      // 只被原始 SSE 捕获到；这里也要刷新空闲计时，否则持续思考会被误判为超时。
      rawReasoningLength = rawFull.length;
      touch();
    }
    const rawReasoning = rawFull.slice(rawReasoningOffset);
    const text = (sdkReasoning || rawReasoning).trim().slice(0, 40_000);
    if (!text || text === lastSent) return;
    lastSent = text;
    progressChain = progressChain.then(() => onReasoning(text)).catch(() => {});
  };
  const flushCode = () => {
    if (!onWriting || codeChars <= 0) return;
    const path = latestOperationPath(outputText);
    const snapshot = `${codeChars}\u0000${path ?? ""}`;
    if (snapshot === lastReportedCode) return;
    lastReportedCode = snapshot;
    const chars = codeChars;
    progressChain = progressChain.then(() => onWriting(chars, path)).catch(() => {});
  };
  const timer = setInterval(() => { flush(); flushCode(); }, 700);
  // 流式响应时按“多少秒没有新片段”判断超时，避免模型思考/生成稍长就被误杀；
  // 仍保留整个任务的总预算。
  const controller = new AbortController();
  let abortCause: "idle" | "total" | null = null;
  const hardTimer = setTimeout(() => {
    abortCause = "total";
    controller.abort();
  }, Math.max(0, remaining));
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  const touch = () => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      abortCause = "idle";
      controller.abort();
    }, MODEL_REQUEST_TIMEOUT_MS);
  };
  touch();
  try {
    const stream = streamText({ ...request, abortSignal: controller.signal });
    for await (const part of stream.fullStream) {
      touch();
      if (part.type === "reasoning-delta") sdkReasoning += part.text;
      else if (part.type === "text-delta") {
        codeChars += part.text.length;
        outputText += part.text;
      }
    }
    const output = await stream.output;
    flush();
    flushCode();
    await progressChain;
    if (!output) throw new Error("模型返回了空结果");
    return output;
  } catch (error) {
    if (abortCause === "idle") {
      throw new ModelTimeoutError(`模型连续 ${Math.round(MODEL_REQUEST_TIMEOUT_MS / 1000)} 秒没有返回新内容，本次请求已超时。`);
    }
    if (abortCause === "total") throw new ModelTimeoutError("本次生成已超过时间预算。");
    throw error;
  } finally {
    clearInterval(timer);
    clearTimeout(hardTimer);
    if (idleTimer) clearTimeout(idleTimer);
    await progressChain;
  }
}

/** 结构化输出被截断/不合法，或流式请求意外空闲超时时，同模型自动再试一次。 */
async function requestEditOutputResilient(
  candidate: EditCandidate,
  prompt: string,
  systemPrompt: string,
  deadline: number,
  onReasoning?: (text: string) => void | Promise<void>,
  onWriting?: (chars: number, path?: string | null) => void | Promise<void>,
  onRetry?: (reason: "parse" | "timeout") => void | Promise<void>,
): Promise<EditResponse> {
  try {
    return await requestEditOutput(candidate, prompt, systemPrompt, deadline, onReasoning, onWriting);
  } catch (error) {
    const timedOut = error instanceof ModelTimeoutError;
    if (!NoObjectGeneratedError.isInstance(error) && !timedOut) throw error;
    if (NoObjectGeneratedError.isInstance(error)) {
      const cause = error.cause instanceof Error ? error.cause.message.slice(0, 140) : "unknown";
      console.warn(`[atoms] 模型结构化输出解析失败，准备自动重试：finish=${error.finishReason ?? "unknown"}；chars=${error.text?.length ?? 0}；cause=${cause}`);
    }
    await onRetry?.(timedOut ? "timeout" : "parse");
    const retryPrompt = timedOut
      ? prompt
      : `${prompt}\n\n上一次返回的 JSON 无法解析。请立即重新返回一个完整、合法的 JSON 对象：不要用 Markdown 代码围栏，不要添加解释文字，不要省略字段，思考尽量简短。`;
    return requestEditOutput(candidate, retryPrompt, systemPrompt, deadline, onReasoning, onWriting);
  }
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
  return `用户的原始需求：${input.originalPrompt}${input.selected}

你上一次给出的文件操作应用后，页面在真实渲染检查中失败了：
${input.failure}

请直接修复这个问题。常见原因是：导入了不存在的组件或导出、src/App.tsx 没有 export default、App.tsx 只写了 import 或注释占位、JSX/TSX 语法写坏、组件 render 时抛错、页面返回空内容。请把完整实现写进 src/App.tsx，不要新建组件文件或只写占位。请检查相关文件并返回实际修复操作，不要只解释。write 操作必须是完整文件内容，并保留用户的原始需求和已完成的内容。修复后逐项确认：默认导出存在、导入都存在、标签括号完整。
这是第 ${input.attempt}/${MAX_PREVIEW_REPAIR_ATTEMPTS} 次自动修复。

当前项目文件（包含上一次失败的修改）：
${projectContext(input.files)}`;
}

export async function editSiteWithModel(args: {
  files: ProjectFile[];
  prompt: string;
  selectedElement?: SelectedElement | null;
  /** create 用于从最小脚手架自由生成；默认 edit 是现有项目上的最小修改。 */
  intent?: "edit" | "create";
  /** 让任务卡片显示当前是在自由设计、检查还是自动修复，不再看起来一直停在同一行。 */
  onStage?: (message: string, phase?: EditStagePhase) => void | Promise<void>;
  /** 流式思考；startNew 表示换模型或进入自动修复轮次，上一段需要保留为历史。 */
  onReasoning?: (update: EditReasoningUpdate) => void | Promise<void>;
}): Promise<EditProposal> {
  const candidates = await resolveModelAttempts();
  if (candidates.length === 0) {
    throw new ModelNotConfiguredError("当前没有可用的模型，请在模型设置中填写 API Key 和模型名称。");
  }
  const selected = args.selectedElement
    ? `\n用户在预览中选中的元素：${JSON.stringify(args.selectedElement)}。如果用户说“这里/这个按钮/这个区块”，优先修改该元素对应的内容或样式。`
    : "";
  const usesReact = args.files.some((file) => file.path === "src/main.tsx");
  const intent = args.intent ?? "edit";
  const systemPrompt = intent === "create" ? CREATIVE_SYSTEM_PROMPT : EDIT_SYSTEM_PROMPT;
  const basePrompt = `${intent === "create" ? "用户创作需求" : "用户修改要求"}：${args.prompt}${selected}\n\n当前项目文件：${projectContext(args.files)}`;
  const deadline = Date.now() + TOTAL_GENERATION_BUDGET_MS;
  const report = async (message: string, phase?: EditStagePhase) => {
    if (!args.onStage) return;
    try { await args.onStage(message, phase); } catch { /* 进度写入失败不打断生成 */ }
  };

  const failures: string[] = [];
  for (const candidate of candidates) {
    if (Date.now() >= deadline) break;
    try {
      await report(intent === "create" ? "正在自由设计页面与交互…" : "正在规划文件变更…", "plan");
      await args.onReasoning?.({
        text: "",
        startNew: true,
        label: `我的模型 · ${candidate.modelId ?? candidate.label ?? candidate.name}`,
      });
      const reasoningSink = args.onReasoning
        ? (text: string) => args.onReasoning?.({ text })
        : undefined;
      const writingSink = args.onStage
        ? (chars: number, path?: string | null) =>
            report(
              path ? `正在编写 ${path}（已生成 ${chars} 字）…` : `正在编写页面代码（已生成 ${chars} 字）…`,
              "write",
            )
        : undefined;
      const retryNotice = async (reason: "parse" | "timeout") => {
        await args.onReasoning?.({
          text: "",
          startNew: true,
          label: reason === "timeout" ? "模型没有响应 · 正在重试" : "模型输出解析失败 · 正在重试",
        });
        await report(reason === "timeout" ? "模型这段时间没有返回新内容，正在自动重试…" : "模型输出无法解析，正在自动重试…");
      };
      const first = await requestEditOutputResilient(
        candidate,
        basePrompt,
        systemPrompt,
        deadline,
        reasoningSink,
        writingSink,
        retryNotice,
      );
      const firstOperations = operationsFromOutput(first);
      if (firstOperations.length === 0) {
        return {
          provider: candidate.name,
          operations: [],
          summary: first.summary,
          reply: first.reply || "模型没有返回文件修改，原项目保持不变。可以换一种更具体的说法再试。",
          suggestions: withThreeSuggestions(first.suggestions, intent),
          autoRepairCount: 0,
          verification: "未修改文件",
        };
      }

      let working = applyOperations(args.files, firstOperations);
      await report("已收到文件方案，正在检查页面能否正常渲染…", "verify");
      let failure = await validateEditedFiles(working);
      let repairCount = 0;
      let lastRepairRequestError: string | null = null;
      const summaries = [...first.summary];
      let reply = first.reply;
      let suggestions = first.suggestions;

      while (failure && repairCount < MAX_PREVIEW_REPAIR_ATTEMPTS) {
        repairCount += 1;
        await report(`检测到页面无法渲染，正在自动修复（${repairCount}/${MAX_PREVIEW_REPAIR_ATTEMPTS}）…`, "verify");
        await args.onReasoning?.({
          text: "",
          startNew: true,
          label: `自动修复 · 第 ${repairCount}/${MAX_PREVIEW_REPAIR_ATTEMPTS} 次`,
        });
        let repaired: EditResponse;
        try {
          repaired = await requestEditOutputResilient(
            candidate,
            repairPrompt({
              originalPrompt: args.prompt,
              selected,
              files: working,
              failure,
              attempt: repairCount,
            }),
            systemPrompt,
            deadline,
            args.onReasoning ? (text: string) => args.onReasoning?.({ text }) : undefined,
            writingSink,
            retryNotice,
          );
        } catch (repairError) {
          lastRepairRequestError = repairError instanceof Error ? repairError.message : "未知错误";
          console.warn(`[atoms] 第 ${repairCount} 次自动修复请求失败，继续尝试：${lastRepairRequestError.slice(0, 120)}`);
          continue;
        }
        lastRepairRequestError = null;
        const repairOperations = operationsFromOutput(repaired);
        if (repairOperations.length === 0) {
          failure = `第 ${repairCount} 次自动修复没有返回文件操作`;
          continue;
        }
        working = applyOperations(working, repairOperations);
        await report("已应用修复，正在再次检查页面…", "verify");
        failure = await validateEditedFiles(working);
        summaries.push(...repaired.summary);
        if (!failure) {
          if (repaired.reply) reply = repaired.reply;
          if (repaired.suggestions.length > 0) suggestions = repaired.suggestions;
        }
      }

      if (failure) {
        const repairErrorNote = lastRepairRequestError
          ? `；最后一次自动修复请求也失败：${lastRepairRequestError}`
          : "";
        throw new Error(`修改后页面无法正常渲染；自动修复 ${repairCount} 次后仍未通过：${failure}${repairErrorNote}`);
      }
      suggestions = withThreeSuggestions(suggestions, intent);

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
      const label = `我的模型（${candidate.modelId ?? candidate.label ?? candidate.name}）`;
      const reason = error instanceof Error ? error.message.replace(/\s+/g, " ").trim().slice(0, 180) : "未知错误";
      failures.push(`${label}：${reason}`);
      console.warn(`[atoms] 修改请求的模型候选 ${candidate.label ?? candidate.modelId ?? candidate.name} 未成功，尝试下一个：${error instanceof Error ? error.message.slice(0, 120) : "未知错误"}`);
      if (Date.now() < deadline) await report("当前模型没有成功，正在换下一个可用模型…");
    }
  }
  if (Date.now() >= deadline) {
    throw new ModelRequestError(`自动生成超过 ${Math.round(TOTAL_GENERATION_BUDGET_MS / 1000)} 秒，已停止本次任务，原项目保持不变。请重试，或把需求缩小一些再试。`);
  }
  const failureSummary = failures.join("；");
  throw new ModelRequestError(
    failureSummary
      ? modelRequestMessage(new Error(failureSummary), "当前模型未能完成修改，原项目保持不变。请检查模型设置里的接口地址或模型名后重试。")
      : "当前模型没有返回结果，原项目保持不变，请稍后重试。",
  );
}
