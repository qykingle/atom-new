import type { ProviderName } from "@/lib/types";

export interface ModelSuggestion {
  value: string;
  family: string;
}

/**
 * 主流模型名称的快捷候选。模型 ID 会随服务商更新，输入框始终允许直接输入其他名称。
 * 2026-12 参考 OpenAI、DeepSeek、通义千问、智谱和 Vercel AI Gateway 的公开模型列表整理。
 */
export const MODEL_SUGGESTIONS: Record<ProviderName, ModelSuggestion[]> = {
  openai: [
    { value: "gpt-5.4", family: "OpenAI" },
    { value: "gpt-5.4-mini", family: "OpenAI" },
    { value: "gpt-5.2", family: "OpenAI" },
    { value: "gpt-5-mini", family: "OpenAI" },
    { value: "gpt-4.1-mini", family: "OpenAI" },
    { value: "deepseek-flash", family: "DeepSeek" },
    { value: "deepseek-v4-pro", family: "DeepSeek" },
    { value: "deepseek-v4.1-flash", family: "DeepSeek · 百炼" },
    { value: "qwen3.7-plus", family: "通义千问" },
    { value: "qwen-plus", family: "通义千问" },
    { value: "glm-5.3", family: "智谱 GLM" },
    { value: "glm-5.3-flash", family: "智谱 GLM" },
    { value: "moonshot-v1-128k", family: "Moonshot" },
  ],
  gateway: [
    { value: "openai/gpt-5.4", family: "OpenAI" },
    { value: "openai/gpt-5.4-mini", family: "OpenAI" },
    { value: "openai/gpt-5.2", family: "OpenAI" },
    { value: "openai/gpt-4.1-mini", family: "OpenAI" },
    { value: "deepseek/deepseek-v4.1-flash", family: "DeepSeek" },
    { value: "anthropic/claude-sonnet-4.6", family: "Anthropic" },
    { value: "anthropic/claude-opus-4.6", family: "Anthropic" },
    { value: "google/gemini-3.1-pro", family: "Google" },
    { value: "google/gemini-3.1-flash-lite-preview", family: "Google" },
  ],
};
