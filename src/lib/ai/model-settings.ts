import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { headers } from "next/headers";
import type { ProviderName } from "@/lib/types";
import { decodeSessionModelHeader, SESSION_MODEL_HEADER, type SessionModelSettings } from "./model-session";
import { readDatabaseDefaultModelSettings } from "./database-model-settings";

export const DEFAULT_MODELS: Record<ProviderName, string> = {
  openai: "gpt-4.1-mini",
  gateway: "openai/gpt-4.1-mini",
};

export interface StoredModelSettings {
  provider: ProviderName;
  model: string;
  baseUrl: string;
  apiKey: string;
  updatedAt: string;
}

export interface EffectiveModelSettings {
  provider: ProviderName;
  model: string;
  baseUrl: string;
  apiKey: string;
  source: "session" | "settings" | "database" | "env";
  updatedAt: string | null;
}

export interface ModelSettingsView {
  configured: boolean;
  provider: ProviderName | null;
  model: string;
  baseUrl: string;
  apiKeyConfigured: boolean;
  source: "session" | "settings" | "database" | "env" | "none";
  updatedAt: string | null;
  hasSavedSettings: boolean;
}

export class ModelSettingsValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ModelSettingsValidationError";
  }
}

function isProviderName(value: unknown): value is ProviderName {
  return value === "openai" || value === "gateway";
}

function settingsFilePath(): string {
  return process.env.ATOMS_MODEL_SETTINGS_FILE?.trim() || path.join(process.cwd(), ".data", "atoms-model-settings.json");
}

function parseStoredSettings(raw: string): StoredModelSettings | null {
  try {
    const parsed = JSON.parse(raw) as Partial<StoredModelSettings>;
    if (!isProviderName(parsed.provider)) return null;
    const model = typeof parsed.model === "string" ? parsed.model.trim() : "";
    const apiKey = typeof parsed.apiKey === "string" ? parsed.apiKey.trim() : "";
    if (!model || !apiKey) return null;
    return {
      provider: parsed.provider,
      model,
      baseUrl: typeof parsed.baseUrl === "string" ? parsed.baseUrl.trim() : "",
      apiKey,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : "",
    };
  } catch {
    return null;
  }
}

export async function readStoredModelSettings(): Promise<StoredModelSettings | null> {
  try {
    return parseStoredSettings(await readFile(settingsFilePath(), "utf8"));
  } catch {
    return null;
  }
}

async function writeStoredModelSettings(settings: StoredModelSettings): Promise<void> {
  const filePath = settingsFilePath();
  await mkdir(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  await writeFile(tempPath, JSON.stringify(settings, null, 2), { encoding: "utf8", mode: 0o600 });
  await rename(tempPath, filePath);
}

export async function saveModelSettings(input: {
  provider: ProviderName;
  model: string;
  baseUrl?: string;
  apiKey?: string;
}): Promise<ModelSettingsView> {
  const model = input.model.trim();
  if (!model) throw new ModelSettingsValidationError("请输入模型名称");
  const baseUrl = (input.baseUrl ?? "").trim();
  if (baseUrl && !/^https?:\/\//i.test(baseUrl)) {
    throw new ModelSettingsValidationError("接口地址需要以 http:// 或 https:// 开头");
  }

  const existing = await readStoredModelSettings();
  const apiKey = input.apiKey?.trim() || existing?.apiKey || "";
  if (!apiKey) throw new ModelSettingsValidationError("请输入 API Key");

  await writeStoredModelSettings({
    provider: input.provider,
    model,
    baseUrl,
    apiKey,
    updatedAt: new Date().toISOString(),
  });
  return getModelSettingsView();
}

export async function clearStoredModelSettings(): Promise<ModelSettingsView> {
  await rm(settingsFilePath(), { force: true });
  return getModelSettingsView();
}

export async function getEffectiveModelSettings(): Promise<EffectiveModelSettings | null> {
  const session = await readRequestSessionModelSettings();
  if (session) {
    return { ...session, source: "session" };
  }

  const stored = await readStoredModelSettings();
  if (stored) {
    return { ...stored, source: "settings" };
  }

  const database = await readDatabaseDefaultModelSettings();
  if (database) {
    return { ...database, source: "database" };
  }

  const openAIKey = process.env.OPENAI_API_KEY?.trim();
  if (openAIKey) {
    return {
      provider: "openai",
      model: process.env.OPENAI_MODEL?.trim() || DEFAULT_MODELS.openai,
      baseUrl: process.env.OPENAI_BASE_URL?.trim() ?? "",
      apiKey: openAIKey,
      source: "env",
      updatedAt: null,
    };
  }

  if (process.env.AI_GATEWAY_API_KEY?.trim() || process.env.VERCEL_OIDC_TOKEN?.trim()) {
    return {
      provider: "gateway",
      model: process.env.AI_GATEWAY_MODEL?.trim() || DEFAULT_MODELS.gateway,
      baseUrl: "",
      apiKey: process.env.AI_GATEWAY_API_KEY?.trim() ?? "",
      source: "env",
      updatedAt: null,
    };
  }

  return null;
}

async function readRequestSessionModelSettings(): Promise<SessionModelSettings | null> {
  try {
    const requestHeaders = await headers();
    return decodeSessionModelHeader(requestHeaders.get(SESSION_MODEL_HEADER));
  } catch {
    // 单元测试或非请求上下文中没有 request headers，继续使用服务端配置。
    return null;
  }
}

export async function getModelSettingsView(): Promise<ModelSettingsView> {
  const [stored, effective] = await Promise.all([readStoredModelSettings(), getEffectiveModelSettings()]);
  if (!effective) {
    return {
      configured: false,
      provider: null,
      model: "",
      baseUrl: "",
      apiKeyConfigured: false,
      source: "none",
      updatedAt: null,
      hasSavedSettings: Boolean(stored),
    };
  }
  return {
    configured: true,
    provider: effective.provider,
    model: effective.model,
    baseUrl: effective.baseUrl,
    apiKeyConfigured: Boolean(effective.apiKey) || effective.provider === "gateway",
    source: effective.source,
    updatedAt: effective.updatedAt,
    hasSavedSettings: Boolean(stored),
  };
}
