"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CircleAlert,
  Clock3,
  Loader2,
  RefreshCw,
  SquareTerminal,
  Wand2,
  XCircle,
} from "lucide-react";
import type { BuildTask, ValidationResult, WorkspaceState } from "@/lib/types";
import type { PreviewIssue } from "@/lib/client/workspace";
import { TASK_STATUS_LABELS, isTaskActive } from "@/lib/client/workspace";
import { ApiRequestError, apiRequest, formatRelativeTime } from "@/lib/client/api";

interface ConsolePanelProps {
  projectId: string;
  state: WorkspaceState;
  previewIssues: PreviewIssue[];
  onOpenPreview: () => void;
  onFixWithAi: (prompt: string) => void;
}

export function ConsolePanel({
  projectId,
  state,
  previewIssues,
  onOpenPreview,
  onFixWithAi,
}: ConsolePanelProps) {
  const [check, setCheck] = useState<ValidationResult | null>(null);
  const [checkRevision, setCheckRevision] = useState<number>(-1);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    apiRequest<ValidationResult>(`/api/projects/${projectId}/check`)
      .then((result) => {
        if (cancelled) return;
        setCheck(result);
        setCheckRevision(state.project.revision);
        setCheckError(null);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setCheckError(error instanceof ApiRequestError ? error.message : "静态检查失败");
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, state.project.revision, nonce]);

  const checking = !check || checkRevision !== state.project.revision;
  const warningCount = check?.warnings.length ?? 0;
  const taskErrorCount = state.tasks.filter((task) => task.status === "failed").length;

  const fixPrompt = useMemo(() => {
    const lines: string[] = ["请检查并修复当前网站里的问题，尽量只修改必要文件，保持现有设计与内容不变。"];
    if (check && check.errors.length > 0) {
      lines.push("", "静态检查错误：", ...check.errors.slice(0, 10).map((item) => `- ${item}`));
    }
    const runtime = previewIssues.slice(-8);
    if (runtime.length > 0) {
      lines.push("", "预览运行时错误：", ...runtime.map((item) => `- [${item.kind}] ${item.message}${item.line ? `（第 ${item.line} 行）` : ""}`));
    }
    return lines.join("\n");
  }, [check, previewIssues]);

  const canFix = Boolean((check && !check.ok) || previewIssues.length > 0);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#fbf9f5]">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#e2d8ca] bg-[#fffdf9] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#2a251f] text-[#f9f2e8]">
            <SquareTerminal className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-[#322b24]">运行与任务日志</p>
            <p className="truncate text-[10px] text-[#93897b]">查看静态检查、任务步骤与预览运行时错误</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setNonce((value) => value + 1)}
            disabled={checking}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#e0d6c8] bg-white px-2.5 text-[11px] font-medium text-[#655b4f] transition hover:border-[#c5ab8f] hover:text-[#824b26] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`} />
            重新检查
          </button>
          <button
            type="button"
            onClick={onOpenPreview}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#e0d6c8] bg-white px-2.5 text-[11px] font-medium text-[#655b4f] transition hover:border-[#c5ab8f] hover:text-[#824b26]"
          >
            打开预览
          </button>
        </div>
      </div>

      <div className="atoms-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto p-3 sm:p-4">
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <SummaryCard label="静态错误" value={check?.errors.length ?? 0} tone={check?.ok ? "good" : "bad"} loading={checking && !check} />
          <SummaryCard label="静态提示" value={warningCount} tone={warningCount > 0 ? "warn" : "neutral"} loading={checking && !check} />
          <SummaryCard label="预览运行时错误" value={previewIssues.filter((item) => item.kind === "runtime").length} tone={previewIssues.some((item) => item.kind === "runtime") ? "bad" : "good"} />
          <SummaryCard label="失败任务" value={taskErrorCount} tone={taskErrorCount > 0 ? "warn" : "neutral"} />
        </div>

        <section className="rounded-xl border border-[#e1d8cb] bg-[#fffdf9]">
          <div className="flex items-center justify-between gap-2 border-b border-[#eee7dc] px-3.5 py-2.5">
            <h2 className="flex items-center gap-2 text-xs font-semibold text-[#3a3128]">
              <CheckCircle2 className="h-4 w-4 text-[#5f826d]" />
              静态检查
              {checking ? <Loader2 className="h-3 w-3 animate-spin text-[#9b5b2f]" /> : null}
            </h2>
            {check ? (
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                  check.ok
                    ? "border-[#c7ddcf] bg-[#f1f9f4] text-[#347157]"
                    : "border-[#e7bdb5] bg-[#fff3f0] text-[#a33c30]"
                }`}
              >
                {check.ok ? "检查通过" : `${check.errors.length} 个错误`}
              </span>
            ) : null}
          </div>
          <div className="space-y-2.5 p-3.5">
            {checkError ? (
              <p className="rounded-lg border border-[#ecc5bd] bg-[#fff4f1] px-3 py-2 text-xs text-[#a23c30]">{checkError}</p>
            ) : null}
            {!check && !checkError ? (
              <p className="flex items-center gap-2 text-xs text-[#80766a]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                正在检查 HTML、CSS 与脚本…
              </p>
            ) : null}
            {check && check.errors.length === 0 && check.warnings.length === 0 ? (
              <p className="flex items-center gap-2 text-xs text-[#40745b]">
                <CheckCircle2 className="h-4 w-4" />
                入口文件、移动端 viewport、本地资源引用与脚本语法均未发现问题。
              </p>
            ) : null}
            {check?.errors.map((item, index) => (
              <LogLine key={`error-${index}`} tone="error" title="错误" message={item} />
            ))}
            {check?.warnings.map((item, index) => (
              <LogLine key={`warning-${index}`} tone="warn" title="提示" message={item} />
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-[#e1d8cb] bg-[#fffdf9]">
          <div className="flex items-center justify-between gap-2 border-b border-[#eee7dc] px-3.5 py-2.5">
            <h2 className="flex items-center gap-2 text-xs font-semibold text-[#3a3128]">
              <CircleAlert className="h-4 w-4 text-[#a2653a]" />
              预览运行时错误
              <span className="rounded-full bg-[#f3eee7] px-1.5 py-0.5 text-[10px] text-[#81766a]">{previewIssues.length}</span>
            </h2>
            {previewIssues.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard
                    ?.writeText(previewIssues.map((item) => `[${item.kind}] ${item.message}`).join("\n"))
                    .catch(() => undefined);
                }}
                className="text-[10px] text-[#8a6b50] hover:underline"
              >
                复制日志
              </button>
            ) : null}
          </div>
          <div className="space-y-2 p-3.5">
            {previewIssues.length === 0 ? (
              <p className="text-xs leading-5 text-[#877d71]">
                暂无预览错误。打开 Preview 后，页面中的 console.error 和未捕获异常会实时显示在这里。
              </p>
            ) : (
              previewIssues.map((issue) => (
                <div
                  key={issue.id}
                  className={`rounded-lg border px-3 py-2 text-xs ${
                    issue.kind === "runtime"
                      ? "border-[#edc6be] bg-[#fff4f1] text-[#98362b]"
                      : "border-[#e8d5b9] bg-[#fdf6ec] text-[#845522]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] opacity-75">
                    <span className="font-semibold uppercase">{issue.kind === "runtime" ? "运行时异常" : "console.error"}</span>
                    <span>{formatRelativeTime(issue.at)}</span>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap break-words font-mono text-[11px] leading-5">{issue.message}</p>
                  {issue.line ? (
                    <p className="mt-1 text-[10px] opacity-75">
                      位置：第 {issue.line} 行{issue.column ? `，第 ${issue.column} 列` : ""}
                    </p>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </section>

        <section className="rounded-xl border border-[#e1d8cb] bg-[#fffdf9]">
          <div className="flex items-center justify-between gap-2 border-b border-[#eee7dc] px-3.5 py-2.5">
            <h2 className="flex items-center gap-2 text-xs font-semibold text-[#3a3128]">
              <SquareTerminal className="h-4 w-4 text-[#6d6255]" />
              任务记录
              <span className="rounded-full bg-[#f3eee7] px-1.5 py-0.5 text-[10px] text-[#81766a]">{state.tasks.length}</span>
            </h2>
          </div>
          <div className="space-y-2.5 p-3.5">
            {state.tasks.length === 0 ? (
              <p className="text-xs text-[#877d71]">还没有任务记录。在左侧发送修改指令后，这里会展示每一步的执行状态。</p>
            ) : (
              state.tasks.slice(0, 10).map((task) => <TaskLog key={task.id} task={task} />)
            )}
          </div>
        </section>
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#e2d8ca] bg-[#fffdf9] px-4 py-2.5">
        <p className="text-[10px] text-[#8d8274]">
          {canFix ? "已汇总可修复的问题，AI 会根据错误信息生成修改。" : "没有需要 AI 修复的阻塞错误。"}
        </p>
        <button
          type="button"
          onClick={() => onFixWithAi(fixPrompt)}
          disabled={!canFix || state.tasks.some((task) => isTaskActive(task.status))}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#8e502a] px-3 text-xs font-semibold text-white transition hover:bg-[#753f20] disabled:bg-[#cfc5b8]"
        >
          <Wand2 className="h-3.5 w-3.5" />
          让 AI 修复
        </button>
      </div>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  tone,
  loading,
}: {
  label: string;
  value: number;
  tone: "good" | "bad" | "warn" | "neutral";
  loading?: boolean;
}) {
  const toneClass = {
    good: "text-[#357158]",
    bad: value > 0 ? "text-[#a23c30]" : "text-[#5c7f6c]",
    warn: value > 0 ? "text-[#925d26]" : "text-[#5c7f6c]",
    neutral: "text-[#4f463c]",
  }[tone];
  return (
    <div className="rounded-xl border border-[#e4dbcf] bg-[#fffdf9] px-3 py-2.5">
      <p className="text-[10px] text-[#8d8274]">{label}</p>
      <p className={`mt-1 text-xl font-semibold tabular-nums ${toneClass}`}>{loading ? "…" : value}</p>
    </div>
  );
}

function LogLine({ tone, title, message }: { tone: "error" | "warn"; title: string; message: string }) {
  return (
    <div
      className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs leading-5 ${
        tone === "error" ? "border-[#edc6be] bg-[#fff4f1] text-[#98362b]" : "border-[#e8d5b9] bg-[#fdf6ec] text-[#845522]"
      }`}
    >
      {tone === "error" ? (
        <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      ) : (
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      )}
      <p className="min-w-0 break-words">
        <span className="mr-1.5 font-semibold">{title}</span>
        {message}
      </p>
    </div>
  );
}

function TaskLog({ task }: { task: BuildTask }) {
  const tone =
    task.status === "completed"
      ? "border-[#c7ddcf] bg-[#f4faf6] text-[#326f55]"
      : task.status === "failed"
        ? "border-[#e8c0b8] bg-[#fff6f3] text-[#9c3d30]"
        : isTaskActive(task.status)
          ? "border-[#e3c9aa] bg-[#fcf3e8] text-[#8a532a]"
          : "border-[#ddd5ca] bg-[#f8f5f0] text-[#71685c]";
  return (
    <div className="rounded-xl border border-[#e8e0d5] bg-[#fdfbf7] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 flex-1 truncate text-xs font-medium text-[#3d352d]">{task.prompt}</p>
        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${tone}`}>
          {TASK_STATUS_LABELS[task.status]}
        </span>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] text-[#93897b]">
        <span className="inline-flex items-center gap-1">
          <Clock3 className="h-3 w-3" />
          {formatRelativeTime(task.createdAt)}
        </span>
        <span>模型：{task.provider}</span>
        {task.filesChanged.length > 0 ? <span>修改 {task.filesChanged.length} 个文件</span> : null}
      </div>
      {task.error ? (
        <p className="mt-2 rounded-lg border border-[#ecc5bd] bg-[#fff4f1] px-2.5 py-1.5 text-[11px] leading-5 text-[#9c3d30]">{task.error}</p>
      ) : null}
      <ul className="mt-2 grid gap-1 sm:grid-cols-2">
        {task.steps.map((step) => (
          <li key={step.id} className="flex items-start gap-1.5 text-[11px] text-[#6f6559]">
            {step.status === "completed" ? (
              <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-[#3c7a5e]" />
            ) : step.status === "running" ? (
              <Loader2 className="mt-0.5 h-3 w-3 shrink-0 animate-spin text-[#9b5b2f]" />
            ) : step.status === "failed" ? (
              <XCircle className="mt-0.5 h-3 w-3 shrink-0 text-[#b24638]" />
            ) : (
              <span className="mt-1 h-2 w-2 shrink-0 rounded-full border border-[#c8bdae]" />
            )}
            <span>
              {step.label}
              {step.detail ? <span className="text-[#9a8f82]"> · {step.detail}</span> : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

