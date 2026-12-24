"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Circle,
  CircleAlert,
  Loader2,
  Sparkles,
} from "lucide-react";
import type { BuildTask, WorkspaceState } from "@/lib/types";
import type { SystemStatus } from "@/lib/client/workspace";
import { isTaskActive } from "@/lib/client/workspace";
import { ApiRequestError, apiRequest } from "@/lib/client/api";

interface ProjectGenerationViewProps {
  projectId: string;
  state: WorkspaceState;
  status: SystemStatus | null;
  task: BuildTask | null;
  onCancel: (taskId: string) => Promise<void>;
}

export function ProjectGenerationView({
  projectId,
  state,
  status,
  task,
  onCancel,
}: ProjectGenerationViewProps) {
  const router = useRouter();
  const [cancelling, setCancelling] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = Boolean(task && isTaskActive(task.status));
  const failed = task?.status === "failed";
  const stopped = task?.status === "cancelled";

  async function cancel() {
    if (!task || cancelling) return;
    setCancelling(true);
    setError(null);
    try {
      await onCancel(task.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "停止生成失败，请稍后重试");
    } finally {
      setCancelling(false);
    }
  }

  async function deleteDraft() {
    if (deleting) return;
    const confirmed = window.confirm("删除这个未生成完成的草稿项目？");
    if (!confirmed) return;
    setDeleting(true);
    setError(null);
    try {
      await apiRequest<{ ok: true }>(`/api/projects/${projectId}`, { method: "DELETE" });
      router.replace("/");
    } catch (reason) {
      setError(reason instanceof ApiRequestError ? reason.message : "删除草稿失败，请稍后重试");
      setDeleting(false);
    }
  }

  const heading = running
    ? "正在生成网站"
    : failed
      ? "网站生成失败"
      : stopped
        ? "已停止生成"
        : "正在载入生成结果";

  return (
    <div className="flex min-h-dvh flex-col bg-[#f7f4ee] text-[#211d17]">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[#e1d8ca] px-4 sm:px-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-[12px] text-[#746b5f] transition hover:text-[#2a241e]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          返回首页
        </Link>
        <span className="text-[12px] font-medium tracking-[0.02em] text-[#8c8377]">Atoms</span>
      </header>

      <main className="flex flex-1 items-start justify-center px-5 py-10 sm:items-center sm:py-16">
        <section className="w-full max-w-[560px]">
          <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9a7b60]">
            <Sparkles className="h-3.5 w-3.5" />
            ATOMS BUILDER
          </p>
          <h1 className="mt-2 text-[27px] font-semibold tracking-[-0.03em] sm:text-[32px]">{heading}</h1>
          <p className="mt-2.5 line-clamp-3 text-[13px] leading-6 text-[#756c60]">{state.project.prompt}</p>

          <div className="mt-6 rounded-2xl border border-[#ded6c9] bg-white p-5 shadow-[0_20px_60px_rgba(52,41,27,0.06)] sm:p-6">
            <div className="flex items-start gap-3">
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  failed
                    ? "bg-[#fff0ec] text-[#b54b3c]"
                    : stopped
                      ? "bg-[#f0ece3] text-[#80766a]"
                      : "bg-[#efe4d4] text-[#8e502a]"
                }`}
              >
                {failed ? (
                  <CircleAlert className="h-4.5 w-4.5" />
                ) : stopped ? (
                  <Circle className="h-4 w-4" />
                ) : (
                  <Loader2 className="h-4.5 w-4.5 animate-spin" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-[#302a23]">
                  {running
                    ? "模型正在生成网站内容"
                    : failed
                      ? "这次没有生成出网站"
                      : stopped
                        ? "生成已停止，没有写入文件"
                        : "正在确认生成结果"}
                </p>
                <p className="mt-1 text-[11px] leading-5 text-[#8b8275]">
                  {running
                    ? `${status?.ai.label ?? "当前模型"} · ${status?.ai.model ?? "正在调用"}`
                    : failed
                      ? "项目草稿仍保留在最近项目里，可以返回首页后删除。"
                      : stopped
                        ? "可以返回首页重新创建，或删除这个草稿。"
                        : "请稍候，页面会自动切换。"}
                </p>
              </div>
            </div>

            {task ? (
              <ol className="mt-5 space-y-2.5 border-t border-[#eee8dd] pt-4" aria-label="生成步骤">
                {task.steps.map((step) => (
                  <li key={step.id} className="flex items-start gap-2.5 text-[12px] leading-5">
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
                      {step.status === "completed" ? (
                        <Check className="h-3.5 w-3.5 text-[#4f8065]" />
                      ) : step.status === "running" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#9b5c2e]" />
                      ) : step.status === "failed" ? (
                        <CircleAlert className="h-3.5 w-3.5 text-[#b54b3c]" />
                      ) : (
                        <Circle className="h-3 w-3 text-[#c1b7a9]" />
                      )}
                    </span>
                    <span className={step.status === "completed" ? "text-[#52493e]" : step.status === "running" ? "font-medium text-[#2d2720]" : "text-[#958b7e]"}>
                      {step.label}
                    </span>
                  </li>
                ))}
              </ol>
            ) : null}

            {failed && task?.error ? (
              <p className="mt-4 break-words rounded-xl border border-[#eec5bc] bg-[#fff6f3] px-3 py-2.5 text-[11px] leading-5 text-[#a04438]">
                {task.error}
              </p>
            ) : null}
            {error ? (
              <p className="mt-4 flex items-start gap-2 rounded-xl border border-[#eec5bc] bg-[#fff6f3] px-3 py-2.5 text-[11px] leading-5 text-[#a04438]">
                <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {error}
              </p>
            ) : null}

            <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[#eee8dd] pt-4">
              {running && task ? (
                <button
                  type="button"
                  onClick={() => void cancel()}
                  disabled={cancelling}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#dfd3c3] bg-white px-3.5 text-[12px] font-medium text-[#695d4e] transition hover:border-[#c8b69f] hover:text-[#6f3d1e] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {cancelling ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Circle className="h-3.5 w-3.5" />}
                  {cancelling ? "正在停止…" : "停止生成"}
                </button>
              ) : null}
              {!running ? (
                <button
                  type="button"
                  onClick={() => void deleteDraft()}
                  disabled={deleting}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[12px] text-[#877c6e] transition hover:bg-[#f4eee4] hover:text-[#b34134] disabled:opacity-60"
                >
                  {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  {deleting ? "正在删除…" : "删除草稿"}
                </button>
              ) : null}
              <Link
                href="/settings"
                className="ml-auto inline-flex h-9 items-center px-2 text-[12px] text-[#8a7d6d] transition hover:text-[#5a4c3c]"
              >
                模型设置
              </Link>
            </div>
          </div>

          {running ? (
            <p className="mt-4 text-[11px] leading-5 text-[#9b9184]">
              生成在后台进行，页面会自动刷新结果。返回首页或关闭页面不会中断生成；只有点击「停止生成」才会终止。
            </p>
          ) : (
            <p className="mt-4 text-[11px] leading-5 text-[#9b9184]">
              这是尚未生成完成的草稿，不是可预览或可发布的项目。
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
