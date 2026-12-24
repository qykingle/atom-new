import { createOpenAI } from "@ai-sdk/openai";
import { createGateway, type LanguageModel } from "ai";
import type { ProviderName } from "@/lib/types";
import {
  getEffectiveModelSettings,
  getModelSettingsView,
  type EffectiveModelSettings,
  type ModelSettingsView,
} from "./model-settings";

export interface ResolvedProvider {
  name: ProviderName;
  model: LanguageModel;
}

export class ModelNotConfiguredError extends Error {
  constructor(message = "尚未配置模型，请先到设置页填写 API Key、模型名称与接口地址。") {
    super(message);
    this.name = "ModelNotConfiguredError";
  }
}

export class ModelRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ModelRequestError";
  }
}

function buildModel(settings: EffectiveModelSettings): LanguageModel {
  if (settings.provider === "gateway") {
    const provider = createGateway(settings.apiKey ? { apiKey: settings.apiKey } : undefined);
    return provider(settings.model) as unknown as LanguageModel;
  }
  const provider = createOpenAI({
    apiKey: settings.apiKey,
    baseURL: settings.baseUrl || undefined,
  });
  return provider(settings.model) as unknown as LanguageModel;
}

export async function resolveProvider(): Promise<ResolvedProvider> {
  const settings = await getEffectiveModelSettings();
  if (!settings) throw new ModelNotConfiguredError();
  return { name: settings.provider, model: buildModel(settings) };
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
  const view = await getModelSettingsView();
  if (!view.configured || !view.provider) {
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
    mode: view.provider,
    label: providerLabel(view.provider),
    note: `当前模型：${view.model}`,
    model: view.model,
    source: view.source,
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
