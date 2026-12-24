import type { PublicWorkspaceState, TaskStatus } from "@/lib/types";

export type WorkspaceState = PublicWorkspaceState;

export interface SystemStatus {
  storage: {
    mode: "postgres" | "file";
    configured: boolean;
    onVercel: boolean;
    label: string;
  };
  ai: {
    configured: boolean;
    mode: "openai" | "gateway" | "none";
    label: string;
    note: string;
    model: string | null;
    source: "session" | "settings" | "env" | "free" | "none";
    preference: "free-first" | "custom-first";
    freeEnabled: boolean;
    customConfigured: boolean;
    customModel: string | null;
    customSource: "session" | "settings" | "env" | null;
  };
  publish: {
    configured: boolean;
    target: string;
    label: string;
  };
}

export type WorkspaceMode = "preview" | "code" | "files" | "console" | "versions" | "publish";

export type SaveState = "saved" | "saving" | "error";

export interface PreviewIssue {
  id: string;
  kind: "runtime" | "console";
  message: string;
  line?: number;
  column?: number;
  at: string;
}

const ACTIVE_TASK_STATUSES: TaskStatus[] = [
  "queued",
  "analyzing",
  "planning",
  "writing",
  "running",
  "rendering",
];

export function isTaskActive(status: TaskStatus): boolean {
  return ACTIVE_TASK_STATUSES.includes(status);
}

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  queued: "排队中",
  analyzing: "分析需求",
  planning: "规划修改",
  writing: "写入文件",
  running: "执行中",
  rendering: "刷新预览",
  completed: "已完成",
  failed: "失败",
  cancelled: "已停止",
  needs_confirmation: "待确认",
};
