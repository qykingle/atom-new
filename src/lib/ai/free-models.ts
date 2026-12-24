export type FreeModelTransport = "chat" | "ovh-anonymous" | "pollinations-classic";

export interface FreeModelCandidate {
  id: string;
  label: string;
  modelId: string;
  baseUrl: string;
  transport: FreeModelTransport;
}

/**
 * 无需 API Key 的匿名免费通道，按尝试顺序排列。
 * 第三方免费接口会调整限额或下线；失败时由上层自动回退到下一个通道。
 */
export const FREE_MODEL_CANDIDATES: FreeModelCandidate[] = [
  {
    id: "kilo",
    label: "Kilo 免费",
    modelId: "kilo-auto/free",
    baseUrl: "https://api.kilo.ai/api/gateway",
    transport: "chat",
  },
  {
    id: "ovh",
    label: "OVHcloud 免费",
    modelId: "gpt-oss-120b",
    baseUrl: "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1",
    transport: "ovh-anonymous",
  },
  {
    id: "pollinations",
    label: "Pollinations 免费",
    modelId: "openai",
    baseUrl: "https://text.pollinations.ai",
    transport: "pollinations-classic",
  },
  {
    id: "llm7",
    label: "LLM7 免费",
    modelId: "gpt-oss:20b",
    baseUrl: "https://api.llm7.io/v1",
    transport: "chat",
  },
];

export function isFreeModelEnabled(): boolean {
  const value = process.env.ATOMS_FREE_MODELS?.trim().toLowerCase();
  return value !== "off" && value !== "0" && value !== "false";
}

export function getFreeModelStatus(): { enabled: boolean; models: Array<{ label: string; model: string }> } {
  return {
    enabled: isFreeModelEnabled(),
    models: FREE_MODEL_CANDIDATES.map((candidate) => ({ label: candidate.label, model: candidate.modelId })),
  };
}
