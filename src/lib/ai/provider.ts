import { createOpenAI } from "@ai-sdk/openai";
import { gateway, type LanguageModel } from "ai";
import type { ProviderName } from "@/lib/types";

export type ProviderChoice = ProviderName | "auto";

export interface ResolvedProvider {
  name: ProviderName;
  model: LanguageModel | null;
  requested: ProviderChoice;
  configured: boolean;
  note?: string;
}

export function hasOpenAIKey(): boolean { return Boolean(process.env.OPENAI_API_KEY?.trim()); }
export function hasGatewayCredentials(): boolean { return Boolean(process.env.AI_GATEWAY_API_KEY?.trim() || process.env.VERCEL_OIDC_TOKEN?.trim()); }

function openAIModel(): LanguageModel {
  const provider = createOpenAI({
    apiKey: process.env.OPENAI_API_KEY!.trim(),
    baseURL: process.env.OPENAI_BASE_URL?.trim() || undefined,
  });
  return provider(process.env.OPENAI_MODEL?.trim() || "gpt-4.1-mini") as unknown as LanguageModel;
}

export function resolveProvider(choice: ProviderChoice = "auto"): ResolvedProvider {
  if (choice === "mock") {
    return { name: "mock", model: null, requested: choice, configured: false, note: "使用确定性 Mock 引擎，不消耗模型额度" };
  }
  if (choice === "openai") {
    if (!hasOpenAIKey()) {
      return { name: "mock", model: null, requested: choice, configured: false, note: "未配置 OPENAI_API_KEY，已自动使用 Mock 兜底" };
    }
    return { name: "openai", model: openAIModel(), requested: choice, configured: true };
  }
  if (choice === "gateway") {
    if (!hasGatewayCredentials()) {
      return { name: "mock", model: null, requested: choice, configured: false, note: "未配置 AI_GATEWAY_API_KEY / VERCEL_OIDC_TOKEN，已自动使用 Mock 兜底" };
    }
    return { name: "gateway", model: gateway(process.env.AI_GATEWAY_MODEL?.trim() || "openai/gpt-4.1-mini"), requested: choice, configured: true };
  }

  if (hasOpenAIKey()) {
    return { name: "openai", model: openAIModel(), requested: choice, configured: true };
  }
  if (hasGatewayCredentials()) {
    return { name: "gateway", model: gateway(process.env.AI_GATEWAY_MODEL?.trim() || "openai/gpt-4.1-mini"), requested: choice, configured: true };
  }
  return { name: "mock", model: null, requested: choice, configured: false, note: "未检测到模型 API Key，自动使用 Mock 引擎完整跑通流程" };
}

export function providerStatus(): { mode: "mock" | "openai" | "gateway"; label: string; note: string } {
  const resolved = resolveProvider("auto");
  if (resolved.name === "openai") return { mode: "openai", label: "OpenAI 已连接", note: `模型：${process.env.OPENAI_MODEL?.trim() || "gpt-4.1-mini"}` };
  if (resolved.name === "gateway") return { mode: "gateway", label: "AI Gateway 已连接", note: `模型：${process.env.AI_GATEWAY_MODEL?.trim() || "openai/gpt-4.1-mini"}` };
  return { mode: "mock", label: "Mock 演示引擎", note: resolved.note ?? "未配置模型密钥，使用本地确定性生成" };
}
