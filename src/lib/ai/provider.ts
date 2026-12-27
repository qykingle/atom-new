import { createOpenAI } from "@ai-sdk/openai";
import { createGateway, type LanguageModel } from "ai";
import type { ProviderName } from "@/lib/types";
import {
  getEffectiveModelSettings,
  type EffectiveModelSettings,
  type ModelSettingsView,
} from "./model-settings";

export interface ResolvedProvider {
  name: ProviderName;
  model: LanguageModel;
  /** 从本次 OpenAI 兼容响应的 reasoning_content / reasoning_text 中收集到的文本。 */
  getReasoningText?: () => string | undefined;
  source?: "session" | "settings" | "database" | "env";
  label?: string;
  modelId?: string;
}

export class ModelNotConfiguredError extends Error {
  constructor(message = "尚未配置模型，请先到设置页填写 API Key、模型名称与接口地址。") {
    super(message);
    this.name = "ModelNotConfiguredError";
  }
}

export class ModelRequestError extends Error {
  readonly reasoning?: string;
  constructor(message: string, options?: { reasoning?: string }) {
    super(message);
    this.name = "ModelRequestError";
    this.reasoning = options?.reasoning;
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function extractReasoningText(payload: unknown): string {
  const root = asRecord(payload);
  if (!root) return "";
  const parts: string[] = [];

  // OpenAI Responses 风格（默认 OpenAI 兼容 provider 使用）。
  if (Array.isArray(root.output)) {
    for (const rawItem of root.output) {
      const item = asRecord(rawItem);
      if (!item || item.type !== "reasoning") continue;
      for (const field of ["content", "summary"]) {
        const list = item[field];
        if (!Array.isArray(list)) continue;
        for (const rawPart of list) {
          const part = asRecord(rawPart);
          if (part && typeof part.text === "string" && part.text.trim()) parts.push(part.text);
        }
      }
    }
  }

  // Chat Completions 风格（DeepSeek 等兼容服务返回 reasoning_content）。
  if (Array.isArray(root.choices)) {
    for (const rawChoice of root.choices) {
      const message = asRecord(asRecord(rawChoice)?.message);
      if (typeof message?.reasoning_content === "string" && message.reasoning_content.trim()) {
        parts.push(message.reasoning_content);
      }
      if (typeof message?.reasoning === "string" && message.reasoning.trim()) {
        parts.push(message.reasoning);
      }
      if (Array.isArray(message?.reasoning_details)) {
        for (const rawDetail of message.reasoning_details) {
          const detail = asRecord(rawDetail);
          if (detail && typeof detail.text === "string" && detail.text.trim()) parts.push(detail.text);
        }
      }
    }
  }

  return Array.from(new Set(parts.map((part) => part.trim()).filter(Boolean))).join("\n\n");
}

function createReasoningCaptureFetch(capture: (text: string) => void): typeof fetch {
  return async (input, init) => {
    const response = await fetch(input, init);
    try {
      const contentType = response.headers.get("content-type") ?? "";
      if (contentType.includes("json")) {
        const text = extractReasoningText(await response.clone().json());
        if (text) capture(text);
      } else if (contentType.includes("text/event-stream") && response.body) {
        void captureReasoningSse(response.clone(), capture);
      }
    } catch {
      // 响应体解析失败时不影响模型请求本身。
    }
    return response;
  };
}

async function captureReasoningSse(response: Response, capture: (text: string) => void): Promise<void> {
  const reader = response.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let buffer = "";
  let accumulated = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline = buffer.indexOf("\n");
      while (newline !== -1) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf("\n");
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (!data || data === "[DONE]") continue;
        try {
          const chunk = asRecord(JSON.parse(data));
          const choice = asRecord(Array.isArray(chunk?.choices) ? chunk.choices[0] : null);
          const delta = asRecord(choice?.delta);
          let piece = typeof delta?.reasoning === "string"
            ? delta.reasoning
            : typeof delta?.reasoning_content === "string"
              ? delta.reasoning_content
              : "";
          if (!piece && Array.isArray(delta?.reasoning_details)) {
            for (const rawDetail of delta.reasoning_details) {
              const detail = asRecord(rawDetail);
              if (typeof detail?.text === "string") piece += detail.text;
            }
          }
          if (piece) {
            accumulated += piece;
            capture(accumulated);
          }
        } catch {
          // 单个 SSE 片段解析失败时继续读取下一段。
        }
      }
    }
  } catch {
    // 流被取消或连接中断时不影响主模型调用。
  } finally {
    reader.releaseLock();
  }
}

function buildModel(settings: EffectiveModelSettings, captureFetch?: typeof fetch): LanguageModel {
  if (settings.provider === "gateway") {
    const provider = createGateway(settings.apiKey ? { apiKey: settings.apiKey } : undefined);
    return provider(settings.model) as unknown as LanguageModel;
  }
  const provider = createOpenAI({
    apiKey: settings.apiKey,
    baseURL: settings.baseUrl || undefined,
    ...(captureFetch ? { fetch: captureFetch } : {}),
  });
  // OpenAI 兼容接口（DeepSeek、Moonshot 等）通常只支持 Chat Completions。
  // 填写了自定义 Base URL 时走 .chat()，官方 OpenAI 默认地址仍保留 Responses API。
  return (settings.baseUrl ? provider.chat(settings.model) : provider(settings.model)) as unknown as LanguageModel;
}

function buildSettingsAttempt(settings: EffectiveModelSettings): ResolvedProvider {
  let capturedReasoning: string | undefined;
  const captureFetch =
    settings.provider === "openai"
      ? createReasoningCaptureFetch((text) => {
          capturedReasoning = text;
        })
      : undefined;
  return {
    name: settings.provider,
    model: buildModel(settings, captureFetch),
    getReasoningText: () => capturedReasoning,
    source: settings.source,
    label: providerLabel(settings.provider),
    modelId: settings.model,
  };
}

/**
 * 只使用用户自己配置的模型：当前标签页临时 Key → 服务端设置 → 数据库平台默认 → 环境变量。
 * 不再调用任何匿名免费模型；没有配置时 resolveProvider 会给出未配置错误。
 */
export async function resolveModelAttempts(): Promise<ResolvedProvider[]> {
  const settings = await getEffectiveModelSettings();
  return settings ? [buildSettingsAttempt(settings)] : [];
}

export async function resolveProvider(): Promise<ResolvedProvider> {
  const attempts = await resolveModelAttempts();
  if (attempts.length === 0) throw new ModelNotConfiguredError();
  return attempts[0];
}

function providerLabel(provider: ProviderName): string {
  return provider === "openai" ? "OpenAI 兼容" : "AI Gateway";
}

export interface ProviderStatus {
  configured: boolean;
  mode: ProviderName | "none";
  label: string;
  note: string;
  model: string | null;
  source: ModelSettingsView["source"];
}

export async function providerStatus(): Promise<ProviderStatus> {
  const attempts = await resolveModelAttempts();
  const first = attempts[0];
  if (!first) {
    return {
      configured: false,
      mode: "none",
      label: "未配置模型",
      note: "打开设置，填写模型 API Key 与模型名称",
      model: null,
      source: "none",
    };
  }
  return {
    configured: true,
    mode: first.name,
    label: providerLabel(first.name),
    note: `当前模型：${first.modelId ?? ""}`,
    model: first.modelId ?? null,
    source: first.source ?? "settings",
  };
}

/** Keep provider errors actionable without exposing credentials. */
export function modelRequestMessage(error: unknown, fallback: string): string {
  const raw = error instanceof Error ? error.message : "";
  const safe = raw
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
    .replace(/sk-[a-zA-Z0-9_-]{10,}/g, "sk-***")
    .trim();
  return safe ? `${fallback}（${safe.slice(0, 220)}）` : fallback;
}
