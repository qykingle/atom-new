import {
  encodeSessionModelHeader,
  readBrowserSessionModelSettings,
  SESSION_MODEL_HEADER,
} from "@/lib/ai/model-session";
import {
  MODEL_PREFERENCE_HEADER,
  readBrowserModelPreference,
} from "@/lib/ai/model-preference";

export class ApiRequestError extends Error {
  readonly status: number;
  readonly details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.details = details;
  }
}

interface ApiOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
}

export async function apiRequest<T>(url: string, options: ApiOptions = {}): Promise<T> {
  const { body, headers, ...init } = options;
  const sessionSettings = url.startsWith("/") ? readBrowserSessionModelSettings() : null;
  const modelPreference = url.startsWith("/") ? readBrowserModelPreference() : null;
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(sessionSettings ? { [SESSION_MODEL_HEADER]: encodeSessionModelHeader(sessionSettings) } : {}),
        ...(modelPreference ? { [MODEL_PREFERENCE_HEADER]: modelPreference } : {}),
        ...(headers ?? {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiRequestError("无法连接服务，请检查网络后重试", 0);
  }

  let payload: unknown = null;
  const text = await response.text();
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }
  if (!response.ok) {
    const record = payload && typeof payload === "object" ? (payload as { error?: unknown; details?: unknown }) : null;
    const message = typeof record?.error === "string" ? record.error : `请求失败（${response.status}）`;
    throw new ApiRequestError(message, response.status, record?.details);
  }
  return payload as T;
}

export function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "未知时间";
  const diff = Date.now() - date.getTime();
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diff < minute) return "刚刚";
  if (diff < hour) return `${Math.floor(diff / minute)} 分钟前`;
  if (diff < day) return `${Math.floor(diff / hour)} 小时前`;
  if (diff < 7 * day) return `${Math.floor(diff / day)} 天前`;
  return date.toLocaleDateString("zh-CN", { year: "numeric", month: "short", day: "numeric" });
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "未知时间";
  return date.toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}
