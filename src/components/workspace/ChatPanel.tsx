"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  AlertCircle,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Circle,
  Code2,
  FileCode2,
  Loader2,
  MousePointer2,
  SendHorizontal,
  Settings2,
  Sparkles,
  Square,
  UserRound,
  X,
} from "lucide-react";
import type { BuildTask, Message, SelectedElement, TaskStep, WorkspaceState } from "@/lib/types";
import { TASK_STATUS_LABELS, isTaskActive, type SystemStatus } from "@/lib/client/workspace";
import { formatRelativeTime } from "@/lib/client/api";

interface ChatPanelProps {
  state: WorkspaceState;
  status: SystemStatus | null;
  selectedElement: SelectedElement | null;
  activeTaskId: string | null;
  onSend: (content: string, element: SelectedElement | null) => Promise<void>;
  onCancelTask: (taskId: string) => Promise<void>;
  onRetryGeneration: () => Promise<void>;
  onClearSelection: () => void;
  onViewCode: (path: string) => void;
}

const QUICK_PROMPTS = [
  "把首页背景改成米白色",
  "把主按钮改成深棕色",
  "增加客户评价区块",
  "让页面更有高级感",
  "补充移动端适配",
  "增加常见问题区块",
];

export function ChatPanel({
  state,
  status,
  selectedElement,
  activeTaskId,
  onSend,
  onCancelTask,
  onRetryGeneration,
  onClearSelection,
  onViewCode,
}: ChatPanelProps) {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const activeTask = useMemo(
    () => state.tasks.find((task) => task.id === activeTaskId) ?? null,
    [state.tasks, activeTaskId],
  );
  const latestTask = activeTask ?? state.tasks[0] ?? null;
  const running = Boolean(activeTask && isTaskActive(activeTask.status));
  const generationIncomplete = state.versions.length === 0;
  const composerBlocked = running || generationIncomplete;
  const generationDone = latestTask?.steps.filter((step) => step.status === "completed").length ?? 0;
  const generationTotal = latestTask?.steps.length ?? 0;
  const generationPercent = generationTotal > 0 ? Math.round((generationDone / generationTotal) * 100) : 0;
  const assistantLabel = status?.ai.label ?? "AI 助手";

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
  }, [state.messages.length, activeTask?.status, activeTask?.steps]);

  async function submit(content: string) {
    const text = content.trim();
    if (text.length < 2 || sending || running || generationIncomplete) return;
    setSending(true);
    setError(null);
    try {
      await onSend(text, selectedElement);
      setDraft("");
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "指令发送失败，请稍后重试");
    } finally {
      setSending(false);
    }
  }

  async function cancel() {
    if (!activeTask || cancelling) return;
    setCancelling(true);
    try {
      await onCancelTask(activeTask.id);
    } finally {
      setCancelling(false);
    }
  }

  async function retry() {
    if (retrying) return;
    setRetrying(true);
    try {
      await onRetryGeneration();
    } finally {
      setRetrying(false);
    }
  }

  function applySuggestion(value: string) {
    setDraft(value);
    requestAnimationFrame(() => textareaRef.current?.focus());
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#ece4d8] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#2a251f] text-[#f8f1e7]">
            <Bot className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[#2b251f]">Atoms 协作助手</p>
            <p className="truncate text-[11px] text-[#8b8174]">{assistantLabel} · 中文对话生成与修改</p>
          </div>
        </div>
        <span className="hidden shrink-0 rounded-full border border-[#e3d9ca] bg-[#faf6ef] px-2.5 py-1 text-[10px] font-medium text-[#7d6f5f] sm:inline-flex">
          {generationIncomplete
            ? latestTask
              ? latestTask.status === "failed"
                ? "生成失败"
                : latestTask.status === "cancelled"
                  ? "已停止生成"
                  : `持续构建 · ${generationDone}/${generationTotal} 步`
              : "准备生成"
            : `${state.files.length} 个文件`}
        </span>
      </div>

      {generationIncomplete && latestTask ? (
        <div className="shrink-0 border-b border-[#eee4d5] bg-[#fffaf3] px-4 py-2">
          <div className="flex items-center justify-between gap-2 text-[10px] text-[#8e7d6a]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#855830]">
              {running ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
              {running ? "持续构建" : latestTask.status === "failed" ? "生成失败" : latestTask.status === "cancelled" ? "生成已停止" : "生成"}
            </span>
            <span>{generationDone} / {generationTotal} 步</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#eee3d4]">
            <div
              className={`h-full rounded-full transition-all duration-500 ${latestTask.status === "failed" ? "bg-[#c26758]" : running ? "bg-[#a86434]" : "bg-[#819c87]"}`}
              style={{ width: `${running ? Math.max(generationPercent, 8) : generationPercent}%` }}
            />
          </div>
        </div>
      ) : null}

      {latestTask && !generationIncomplete ? (
        <TaskCard
          task={latestTask}
          isActive={running && latestTask.id === activeTaskId}
          cancelling={cancelling}
          onCancel={() => void cancel()}
        />
      ) : null}

      <div ref={scrollRef} className="atoms-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {state.messages.length === 0 && !generationIncomplete ? (
          <div className="rounded-2xl border border-dashed border-[#d9cfc0] bg-[#fbf8f2] px-4 py-6">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#f1e3d3] text-[#8e502a]">
              <Sparkles className="h-4 w-4" />
            </div>
            <h2 className="mt-3 text-sm font-semibold text-[#30282a]">用一句话开始迭代你的网站</h2>
            <p className="mt-1.5 text-xs leading-5 text-[#7d7468]">
              直接告诉我你想改哪里。例如改变配色、重写文案、增加区块，或选中右侧页面元素后只修改它。
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.slice(0, 3).map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => applySuggestion(prompt)}
                  className="rounded-lg border border-[#e2d6c5] bg-white px-2.5 py-1.5 text-[11px] text-[#625446] transition hover:border-[#bf9c7d] hover:text-[#7f4a26]"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          state.messages.map((message) => (
            <MessageBubble key={message.id} message={message} onSuggestion={applySuggestion} />
          ))
        )}
        {generationIncomplete && latestTask ? (
          <GenerationTurn
            task={latestTask}
            cancelling={cancelling}
            retrying={retrying}
            onCancel={() => void cancel()}
            onRetry={() => void retry()}
          />
        ) : null}
      </div>

      <div className="shrink-0 border-t border-[#e7ded1] bg-[#fffaf4] px-3 pb-3 pt-2.5 sm:px-4">
        {selectedElement ? (
          <div className="mb-2 rounded-xl border border-[#d8bd9f] bg-[#fbf0e4] p-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#7a4a26]">
                  <MousePointer2 className="h-3.5 w-3.5" />
                  已选中页面元素
                </p>
                <p className="mt-1 truncate font-mono text-[11px] text-[#5f4c3a]" title={selectedElement.selector}>
                  {selectedElement.selector || `<${selectedElement.tag}>`}
                </p>
                {selectedElement.text ? (
                  <p className="mt-1 line-clamp-2 text-[11px] leading-4 text-[#7c6a58]">「{selectedElement.text}」</p>
                ) : null}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => onViewCode("index.html")}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#dcc3a6] bg-white text-[#7a4a26] hover:bg-[#fff8ef]"
                  title="在 Code 中打开 index.html"
                  aria-label="在 Code 中查看元素所在文件"
                >
                  <Code2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onClearSelection}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-[#8a745f] hover:bg-[#f1dfcd]"
                  title="取消选择元素"
                  aria-label="取消选择元素"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {error ? (
          <div className="mb-2 flex items-start gap-2 rounded-lg border border-[#ecc5bd] bg-[#fff4f1] px-2.5 py-2 text-xs text-[#a23c30]">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {!composerBlocked && state.messages.length > 0 ? (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.slice(0, 3).map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => applySuggestion(prompt)}
                className="shrink-0 rounded-full border border-[#e3d9cb] bg-white px-2.5 py-1 text-[11px] text-[#6d6254] transition hover:border-[#c6aa8d] hover:text-[#824b26]"
              >
                {prompt}
              </button>
            ))}
          </div>
        ) : null}

        <div className="rounded-2xl border border-[#d9cfc0] bg-white p-2 shadow-[0_10px_28px_rgba(61,45,27,0.06)] focus-within:border-[#bd9a79] focus-within:ring-3 focus-within:ring-[#9b5b2f]/10">
          <textarea
            ref={textareaRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                void submit(draft);
              }
            }}
            rows={3}
            maxLength={4000}
            disabled={composerBlocked}
            placeholder={
              running
                ? "当前任务正在执行，完成后可继续输入…"
                : generationIncomplete
                  ? "网站尚未生成完成，暂时不能发送修改。"
                  : "描述你想怎么修改网站，Enter 发送，Shift + Enter 换行"
            }
            className="block max-h-40 min-h-[64px] w-full resize-none bg-transparent px-2 py-1.5 text-sm leading-6 text-[#2b251f] outline-none placeholder:text-[#a69d91] disabled:cursor-not-allowed disabled:opacity-65"
            aria-label="给 AI 的修改指令"
          />
          <div className="mt-1 flex items-center justify-between gap-2 border-t border-[#f0e9de] pt-2">
            <div className="flex min-w-0 items-center gap-2">
              <Link
                href="/settings"
                className={`inline-flex h-7 max-w-[180px] items-center gap-1.5 rounded-lg border px-2 text-[11px] transition ${
                  status?.ai.configured
                    ? "border-[#e2d9cd] bg-[#fbf8f3] text-[#6f6559] hover:border-[#bd9a79]"
                    : "border-[#e5c7a8] bg-[#fcf3e8] text-[#835023] hover:border-[#c49568]"
                }`}
                title="模型设置"
              >
                <Settings2 className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {status?.ai.configured ? (status.ai.model ?? status.ai.label) : "配置模型"}
                </span>
              </Link>
              <span className="hidden truncate text-[10px] text-[#978d80] sm:inline">
                {selectedElement ? "将结合选中元素理解修改范围" : "修改前自动保留旧版本"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void submit(draft)}
              disabled={composerBlocked || sending || draft.trim().length < 2}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[#2a251f] px-3 text-xs font-semibold text-[#fffaf2] transition hover:bg-[#40362d] disabled:bg-[#c9c0b4]"
            >
              {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <SendHorizontal className="h-3.5 w-3.5" />}
              {running ? "生成中" : generationIncomplete ? "等待生成" : sending ? "发送中" : "发送修改"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function TaskCard({
  task,
  isActive,
  cancelling,
  onCancel,
}: {
  task: BuildTask;
  isActive: boolean;
  cancelling: boolean;
  onCancel: () => void;
}) {
  const doneCount = task.steps.filter((step) => step.status === "completed").length;
  const total = Math.max(task.steps.length, 1);
  const percent = task.status === "completed" ? 100 : Math.round((doneCount / total) * 100);
  const tone =
    task.status === "completed"
      ? "border-[#c7ddcf] bg-[#f4faf6]"
      : task.status === "failed"
        ? "border-[#e8c0b8] bg-[#fff6f3]"
        : task.status === "cancelled"
          ? "border-[#ddd5ca] bg-[#faf7f2]"
          : "border-[#e3c9aa] bg-[#fcf3e8]";

  return (
    <div className={`shrink-0 border-b px-4 py-3 ${tone}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {isActive ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#9a5a2d]" />
          ) : task.status === "completed" ? (
            <Check className="h-3.5 w-3.5 shrink-0 text-[#317a57]" />
          ) : (
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#a44b3d]" />
          )}
          <span className="truncate text-xs font-semibold text-[#3a3027]">
            {isActive ? "正在执行任务" : "最近任务"} · {TASK_STATUS_LABELS[task.status]}
          </span>
        </div>
        {isActive ? (
          <button
            type="button"
            onClick={onCancel}
            disabled={cancelling}
            className="inline-flex h-6 shrink-0 items-center gap-1 rounded-md border border-[#d7bfa5] bg-white/70 px-2 text-[10px] font-medium text-[#7f4d29] hover:bg-white disabled:opacity-60"
          >
            {cancelling ? <Loader2 className="h-3 w-3 animate-spin" /> : <Square className="h-2.5 w-2.5 fill-current" />}
            停止
          </button>
        ) : (
          <span className="shrink-0 text-[10px] text-[#948a7d]">{formatRelativeTime(task.createdAt)}</span>
        )}
      </div>
      <p className="mt-1.5 line-clamp-1 text-[11px] text-[#7d7163]">{task.prompt}</p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/80">
        <div
          className={`h-full rounded-full transition-all duration-500 ${task.status === "failed" ? "bg-[#c26758]" : isActive ? "bg-[#a86434]" : "bg-[#4b886c]"}`}
          style={{ width: `${Math.max(percent, isActive ? 8 : 0)}%` }}
        />
      </div>
      {isActive || task.status === "failed" ? (
        <ul className="mt-2 space-y-1.5">
          {task.steps.map((step) => (
            <StepRow key={step.id} step={step} />
          ))}
        </ul>
      ) : null}
      {task.status === "failed" && task.error ? (
        <p className="mt-2 rounded-md bg-white/70 px-2 py-1.5 text-[11px] leading-4 text-[#9c3e31]">{task.error}</p>
      ) : null}
      {task.status === "completed" && task.resultSummary.length > 0 ? (
        <p className="mt-1.5 line-clamp-2 text-[11px] leading-4 text-[#4d6e5d]">{task.resultSummary.join("；")}</p>
      ) : null}
      {hasTaskReasoning(task) ? (
        <details className="mt-2 rounded-md border border-[#e9dfd1] bg-white/60 px-2 py-1.5">
          <summary className="cursor-pointer select-none text-[10px] font-medium text-[#8a745d]">
            查看模型思考过程{(task.reasoningHistory?.length ?? 0) > 0 ? `（${(task.reasoningHistory?.length ?? 0) + (task.reasoning ? 1 : 0)} 轮）` : ""}
          </summary>
          <ReasoningSections task={task} />
        </details>
      ) : null}
    </div>
  );
}

function StepRow({ step }: { step: TaskStep }) {
  return (
    <li className="flex items-start gap-2 text-[11px]">
      {step.status === "completed" ? (
        <Check className="mt-0.5 h-3 w-3 shrink-0 text-[#317a57]" />
      ) : step.status === "running" ? (
        <Loader2 className="mt-0.5 h-3 w-3 shrink-0 animate-spin text-[#995a2e]" />
      ) : step.status === "failed" ? (
        <AlertCircle className="mt-0.5 h-3 w-3 shrink-0 text-[#b24638]" />
      ) : (
        <Circle className="mt-0.5 h-3 w-3 shrink-0 text-[#c3b8aa]" />
      )}
      <span className={step.status === "running" ? "font-medium text-[#5b402b]" : "text-[#776c5e]"}>
        {step.label}
        {step.detail && step.status === "running" ? <span className="text-[#9a8977]"> · {step.detail}</span> : null}
      </span>
    </li>
  );
}

function reasoningLines(text: string): string[] {
  const lines = text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  const expanded: string[] = [];
  for (const line of lines) {
    if (line.length > 180) {
      expanded.push(...(line.match(/[^。！？]+[。！？]?/g) ?? [line]).map((part) => part.trim()).filter(Boolean));
    } else {
      expanded.push(line);
    }
  }
  return expanded.slice(0, 40);
}

function hasTaskReasoning(task: BuildTask): boolean {
  return Boolean(task.reasoning?.trim() || task.reasoningHistory?.some((item) => item.text.trim()));
}

function ReasoningBullets({ text }: { text: string }) {
  return (
    <ul className="space-y-1.5 text-[10px] leading-4 text-[#7d7163]">
      {reasoningLines(text).map((line, index) => (
        <li key={`${index}-${line.slice(0, 24)}`} className="flex gap-1.5">
          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#bda48b]" />
          <span className="min-w-0 whitespace-pre-wrap break-words">{line}</span>
        </li>
      ))}
    </ul>
  );
}

function ReasoningRound({
  label,
  text,
  live,
  defaultOpen,
}: {
  label: string;
  text: string;
  live: boolean;
  defaultOpen: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`overflow-hidden rounded-md border bg-white/60 ${live ? "border-[#dfccb6]" : "border-[#ebe1d3]"}`}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-2 px-2 py-1.5 text-left transition hover:bg-[#faf5ed]"
      >
        <span className="flex min-w-0 items-center gap-1.5 text-[10px] font-medium text-[#806c57]">
          {live ? <Loader2 className="h-3 w-3 shrink-0 animate-spin text-[#a26031]" /> : <Sparkles className="h-3 w-3 shrink-0" />}
          <span className="truncate">{label}</span>
          <span className="shrink-0 text-[9px] font-normal text-[#b2a592]">{text.length} 字</span>
        </span>
        <ChevronDown className={`h-3 w-3 shrink-0 text-[#9b8a78] transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open ? (
        <div className="border-t border-[#eee4d6] px-2 py-1.5">
          <ReasoningBullets text={text} />
        </div>
      ) : null}
    </div>
  );
}

function ReasoningSections({ task }: { task: BuildTask }) {
  const history = task.reasoningHistory ?? [];
  const rounds = [
    ...history.map((item, index) => ({
      label: item.label || `第 ${index + 1} 轮思考`,
      text: item.text,
      live: false,
      defaultOpen: false,
    })),
    ...(task.reasoning
      ? [{ label: task.reasoningLabel || "当前思考", text: task.reasoning, live: true, defaultOpen: true }]
      : []),
  ];
  return (
    <div className="atoms-scrollbar mt-1.5 max-h-72 space-y-1.5 overflow-y-auto">
      {rounds.map((round, index) => (
        <ReasoningRound key={index} {...round} />
      ))}
    </div>
  );
}

function GenerationTurn({
  task,
  cancelling,
  retrying,
  onCancel,
  onRetry,
}: {
  task: BuildTask;
  cancelling: boolean;
  retrying: boolean;
  onCancel: () => void;
  onRetry: () => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const [thinkingExpanded, setThinkingExpanded] = useState(true);
  const active = isTaskActive(task.status);
  const failed = task.status === "failed";
  const cancelled = task.status === "cancelled";
  const doneCount = task.steps.filter((step) => step.status === "completed").length;
  const total = task.steps.length;
  const tone = failed
    ? "border-[#e8c0b8] bg-[#fff8f5]"
    : cancelled
      ? "border-[#ddd5ca] bg-[#fbf9f5]"
      : "border-[#eadccb] bg-[#fffdf9]";

  return (
    <div className="atoms-fade-up flex gap-2">
      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#e6eee9] text-[#39705a]">
        <Bot className="h-3.5 w-3.5" />
      </span>
      <div className="min-w-0 max-w-[94%] flex-1">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold text-[#3a3128]">Atoms 工程师</span>
          <span
            className={`rounded-full px-1.5 py-0.5 text-[9px] font-medium ${
              active
                ? "bg-[#f5e7d5] text-[#8e5c32]"
                : failed
                  ? "bg-[#fbe6e1] text-[#a34538]"
                  : "bg-[#eeebe4] text-[#7c7264]"
            }`}
          >
            {active ? "正在生成" : failed ? "生成失败" : cancelled ? "已停止" : "已完成"}
          </span>
        </div>

        <div className={`mt-1.5 rounded-2xl rounded-tl-md border px-3 py-2.5 ${tone}`}>
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
            className="flex w-full items-center justify-between gap-2 text-left"
          >
            <span className="text-[11px] font-medium text-[#5c4d3e]">
              已处理 {doneCount} / {total} 步
            </span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5 shrink-0 text-[#948776]" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#948776]" />
            )}
          </button>

          <p className="mt-1 text-[11px] leading-5 text-[#7d7163]">
            {active
              ? "正在按步骤生成网站，进度会实时更新。"
              : failed
                ? "这次生成没有完成，没有写入不完整的文件。"
                : cancelled
                  ? "已停止生成，没有写入任何文件。"
                  : "生成已完成，正在切换到预览。"}
          </p>

          {expanded ? (
            <ul className="mt-2 space-y-1.5 border-t border-[#f0e8dc] pt-2">
              {task.steps.map((step) => (
                <StepRow key={step.id} step={step} />
              ))}
            </ul>
          ) : null}

          {expanded && hasTaskReasoning(task) ? (
            <div className="mt-2 rounded-lg border border-[#eee2d2] bg-white/70 px-2.5 py-2">
              <button
                type="button"
                aria-expanded={thinkingExpanded}
                onClick={() => setThinkingExpanded((value) => !value)}
                className="flex w-full items-center justify-between gap-2 text-left"
              >
                <span className="flex items-center gap-1 text-[10px] font-medium text-[#8a745d]">
                  <Sparkles className="h-3 w-3" />
                  {active ? "模型正在思考" : "模型思考过程"}
                  {(task.reasoningHistory?.length ?? 0) > 0 ? ` · ${(task.reasoningHistory?.length ?? 0) + 1} 轮` : ""}
                </span>
                {thinkingExpanded ? (
                  <ChevronUp className="h-3 w-3 shrink-0 text-[#948776]" />
                ) : (
                  <ChevronDown className="h-3 w-3 shrink-0 text-[#948776]" />
                )}
              </button>
              {thinkingExpanded ? <ReasoningSections task={task} /> : null}
            </div>
          ) : null}

          {active ? (
            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#f0e8dc] pt-2.5">
              <span className="text-[10px] text-[#9a8c7b]">生成完成后会自动显示右侧预览</span>
              <button
                type="button"
                onClick={onCancel}
                disabled={cancelling}
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-[#dcbfa2] bg-white px-2 text-[11px] font-medium text-[#7f4d29] transition hover:bg-[#fff7ee] disabled:opacity-60"
              >
                {cancelling ? <Loader2 className="h-3 w-3 animate-spin" /> : <Square className="h-2.5 w-2.5 fill-current" />}
                停止生成
              </button>
            </div>
          ) : null}

          {failed && task.error ? (
            <p className="mt-2 break-words rounded-md bg-white/75 px-2 py-1.5 text-[10px] leading-4 text-[#9c3e31]">
              {task.error}
            </p>
          ) : null}

          {!active && (failed || cancelled) ? (
            <div className="mt-2.5 flex items-center justify-end gap-2 border-t border-[#f0e8dc] pt-2.5">
              <span className="text-[10px] text-[#9a8c7b]">没有写入不完整的文件，可以重新尝试</span>
              <button
                type="button"
                onClick={onRetry}
                disabled={retrying}
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-[#dcbfa2] bg-white px-2.5 text-[11px] font-medium text-[#7f4d29] transition hover:bg-[#fff7ee] disabled:opacity-60"
              >
                {retrying ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                重新生成
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function MessageBubble({
  message,
  onSuggestion,
}: {
  message: Message;
  onSuggestion: (value: string) => void;
}) {
  if (message.role === "user") {
    return (
      <div className="atoms-fade-up flex justify-end gap-2">
        <div className="max-w-[86%] rounded-2xl rounded-br-md bg-[#2b251f] px-3.5 py-2.5 text-sm leading-6 text-[#fffaf2] shadow-sm">
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
          {message.metadata.selectedElement ? (
            <p className="mt-2 border-t border-white/15 pt-1.5 font-mono text-[10px] text-[#d8c9b7]">
              作用元素：{message.metadata.selectedElement.selector || message.metadata.selectedElement.tag}
            </p>
          ) : null}
          <p className="mt-1 text-right text-[10px] text-[#a99b8c]">{formatRelativeTime(message.createdAt)}</p>
        </div>
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#ddd4c7] bg-white text-[#7d7265]">
          <UserRound className="h-3.5 w-3.5" />
        </span>
      </div>
    );
  }

  if (message.role === "system") {
    return (
      <div className="atoms-fade-up text-center text-[11px] text-[#948a7d]">{message.content}</div>
    );
  }

  const metadata = message.metadata;
  return (
    <div className="atoms-fade-up flex gap-2">
      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#efe2d1] text-[#8c512a]">
        <Bot className="h-3.5 w-3.5" />
      </span>
      <div className="min-w-0 max-w-[92%] flex-1 rounded-2xl rounded-tl-md border border-[#e5dccf] bg-white px-3.5 py-3 shadow-[0_8px_22px_rgba(61,45,27,0.045)]">
        <div className="atoms-markdown text-[13px] leading-6 text-[#3a3128]">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown>
        </div>
        {metadata.filesChanged && metadata.filesChanged.length > 0 ? (
          <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-[#f0e9de] pt-2.5">
            {metadata.filesChanged.map((path) => (
              <span
                key={path}
                className="inline-flex items-center gap-1 rounded-md border border-[#dfd9ce] bg-[#faf8f4] px-1.5 py-0.5 font-mono text-[10px] text-[#64594c]"
              >
                <FileCode2 className="h-3 w-3 text-[#8e6d50]" />
                {path}
              </span>
            ))}
          </div>
        ) : null}
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-[#958a7c]">
          {metadata.verification ? (
            <span className="inline-flex items-center gap-1 text-[#4a7b62]">
              <Check className="h-3 w-3" />
              {metadata.verification}
            </span>
          ) : null}
          {metadata.provider ? <span className="rounded bg-[#f3eee6] px-1.5 py-0.5 uppercase">{metadata.provider}</span> : null}
          <span>{formatRelativeTime(message.createdAt)}</span>
        </div>
        {metadata.suggestions && metadata.suggestions.length > 0 ? (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {metadata.suggestions.slice(0, 4).map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => onSuggestion(suggestion)}
                className="rounded-lg border border-[#e1d6c7] bg-[#fbf8f3] px-2.5 py-1 text-[11px] text-[#725e4a] transition hover:border-[#c5a587] hover:text-[#864e27]"
              >
                {suggestion}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
