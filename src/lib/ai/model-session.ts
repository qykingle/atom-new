import type { ProviderName } from "@/lib/types";

export const SESSION_MODEL_STORAGE_KEY = "atoms-model-session-v1";
export const SESSION_MODEL_HEADER = "x-atoms-model-session";

export interface SessionModelSettings {
  provider: ProviderName;
  model: string;
  baseUrl: string;
  apiKey: string;
  updatedAt: string;
}

function isProviderName(value: unknown): value is ProviderName {
  return value === "openai" || value === "gateway";
}

export function parseSessionModelSettings(value: unknown): SessionModelSettings | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Partial<SessionModelSettings>;
  if (!isProviderName(record.provider)) return null;
  const model = typeof record.model === "string" ? record.model.trim() : "";
  const apiKey = typeof record.apiKey === "string" ? record.apiKey.trim() : "";
  if (!model || !apiKey) return null;
  return {
    provider: record.provider,
    model,
    baseUrl: typeof record.baseUrl === "string" ? record.baseUrl.trim() : "",
    apiKey,
    updatedAt: typeof record.updatedAt === "string" ? record.updatedAt : new Date().toISOString(),
  };
}

export function encodeSessionModelHeader(settings: SessionModelSettings): string {
  return encodeURIComponent(JSON.stringify(settings));
}

export function decodeSessionModelHeader(value: string | null | undefined): SessionModelSettings | null {
  if (!value) return null;
  try {
    return parseSessionModelSettings(JSON.parse(decodeURIComponent(value)));
  } catch {
    return null;
  }
}

/** 仅浏览器端：当前标签页的 sessionStorage，关闭标签页自动清除。 */
export function readBrowserSessionModelSettings(): SessionModelSettings | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_MODEL_STORAGE_KEY);
    return raw ? parseSessionModelSettings(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function writeBrowserSessionModelSettings(settings: SessionModelSettings): void {
  window.sessionStorage.setItem(SESSION_MODEL_STORAGE_KEY, JSON.stringify(settings));
}

export function clearBrowserSessionModelSettings(): void {
  window.sessionStorage.removeItem(SESSION_MODEL_STORAGE_KEY);
}
