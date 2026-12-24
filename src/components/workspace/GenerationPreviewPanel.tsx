"use client";

import { Circle, CircleAlert, Loader2, Monitor } from "lucide-react";
import type { BuildTask } from "@/lib/types";
import { isTaskActive } from "@/lib/client/workspace";

export function GenerationPreviewPanel({ task }: { task: BuildTask | null }) {
  const active = Boolean(task && isTaskActive(task.status));
  const failed = task?.status === "failed";
  const completedSteps = task?.steps.filter((step) => step.status === "completed").length ?? 0;
  const totalSteps = task?.steps.length ?? 0;
  const percent = totalSteps > 0 ? Math.round((completedSteps / totalSteps) * 100) : 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#e2d8ca] bg-[#fffdf9]/95 px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#e5dccf] bg-[#faf6ef] text-[#8a5c38]">
            <Monitor className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-[#322b24]">实时预览</p>
            <p className="truncate text-[10px] text-[#93897b]">
              {active ? "生成完成后自动显示" : failed ? "生成失败" : "等待生成结果"}
            </p>
          </div>
        </div>
      </div>

      <div className="atoms-grid-bg flex min-h-0 flex-1 items-center justify-center overflow-auto p-5 sm:p-8">
        <div className="w-full max-w-[410px] rounded-2xl border border-[#ded6c8] bg-[#fffdf9] px-5 py-7 text-center shadow-[0_20px_55px_rgba(54,42,28,0.08)] sm:px-7 sm:py-8">
          <span
            className={`mx-auto flex h-11 w-11 items-center justify-center rounded-2xl ${
              failed ? "bg-[#fbede8] text-[#b24638]" : "bg-[#f0e4d4] text-[#8e502a]"
            }`}
          >
            {failed ? (
              <CircleAlert className="h-5 w-5" />
            ) : active ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Circle className="h-5 w-5" />
            )}
          </span>
          <h2 className="mt-4 text-[15px] font-semibold text-[#2c261f]">
            {active ? "正在生成你的网站" : failed ? "这次生成没有完成" : "网站还没有生成完成"}
          </h2>
          <p className="mt-2 text-[11px] leading-5 text-[#81776a]">
            {active
              ? "模型正在编写页面结构、样式和交互，完成后会自动载入这里。"
              : failed
                ? "具体原因显示在左侧对话中。可以返回首页重新创建，或删除这个草稿。"
                : "生成已停止。可以返回首页重新创建，或删除这个草稿。"}
          </p>
          {task ? (
            <div className="mx-auto mt-5 max-w-[280px]">
              <div className="flex items-center justify-between text-[10px] text-[#978c7d]">
                <span>生成进度</span>
                <span>{completedSteps} / {totalSteps} 步</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#ebe3d7]">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${failed ? "bg-[#c26758]" : active ? "bg-[#a86434]" : "bg-[#819c87]"}`}
                  style={{ width: `${active ? Math.max(percent, 8) : percent}%` }}
                />
              </div>
            </div>
          ) : null}
          <p className="mt-5 text-[10px] leading-5 text-[#9b9184]">
            {active ? "生成步骤和运行状态在左侧对话框中实时更新。" : "草稿里还没有可预览的文件。"}
          </p>
        </div>
      </div>
    </div>
  );
}
