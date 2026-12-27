import { neon } from "@neondatabase/serverless";
import { eq } from "drizzle-orm";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { modelSettings, type ModelSettingsRow } from "@/lib/db/schema";
import type { ProviderName } from "@/lib/types";

export const DEFAULT_MODEL_SETTINGS_ID = "default";

export interface DatabaseModelSettings {
  provider: ProviderName;
  model: string;
  baseUrl: string;
  apiKey: string;
  updatedAt: string | null;
}

function usesNeonHttp(databaseUrl: string): boolean {
  return /neon\.tech|neon\.build/i.test(databaseUrl) && process.env.DB_DRIVER !== "postgres-js";
}

async function readDefaultModelRow(databaseUrl: string): Promise<ModelSettingsRow | null> {
  if (usesNeonHttp(databaseUrl)) {
    const db = drizzleNeon(neon(databaseUrl));
    const rows = await db
      .select()
      .from(modelSettings)
      .where(eq(modelSettings.id, DEFAULT_MODEL_SETTINGS_ID))
      .limit(1);
    return rows[0] ?? null;
  }

  const client = postgres(databaseUrl, { max: 1, prepare: false, idle_timeout: 20, connect_timeout: 10 });
  try {
    const db = drizzlePostgres(client);
    const rows = await db
      .select()
      .from(modelSettings)
      .where(eq(modelSettings.id, DEFAULT_MODEL_SETTINGS_ID))
      .limit(1);
    return rows[0] ?? null;
  } finally {
    await client.end({ timeout: 5 }).catch(() => {});
  }
}

function isProviderName(value: string): value is ProviderName {
  return value === "openai" || value === "gateway";
}

/**
 * 读取平台默认模型。只在服务端使用，返回对象包含 API Key，不得直接放到 API 响应里。
 * 读取失败（例如还没跑迁移）只记录简短错误并返回 null，不能挡住页面和现有回退链。
 */
export async function readDatabaseDefaultModelSettings(): Promise<DatabaseModelSettings | null> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) return null;

  try {
    const row = await readDefaultModelRow(databaseUrl);
    if (!row) return null;
    if (!isProviderName(row.provider)) return null;
    const model = row.model.trim();
    const apiKey = row.apiKey.trim();
    if (!model || !apiKey) return null;
    return {
      provider: row.provider,
      model,
      baseUrl: row.baseUrl.trim(),
      apiKey,
      updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
    };
  } catch (error) {
    console.warn(
      `[atoms] 读取平台默认模型失败，回退到其它模型配置：${error instanceof Error ? error.message.slice(0, 160) : "未知错误"}`,
    );
    return null;
  }
}

/** 仅供服务端管理脚本 / 管理员调用，API 路由不得把这个能力直接暴露给浏览器。 */
export async function saveDatabaseDefaultModelSettings(input: {
  provider: ProviderName;
  model: string;
  baseUrl?: string;
  apiKey: string;
}): Promise<DatabaseModelSettings> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error("缺少 DATABASE_URL，无法写入平台默认模型");
  }
  const model = input.model.trim();
  const baseUrl = (input.baseUrl ?? "").trim();
  const apiKey = input.apiKey.trim();
  if (!model) throw new Error("默认模型名称不能为空");
  if (!apiKey) throw new Error("默认模型 API Key 不能为空");
  if (baseUrl && !/^https?:\/\//i.test(baseUrl)) {
    throw new Error("默认模型接口地址需要以 http:// 或 https:// 开头");
  }

  const values = {
    id: DEFAULT_MODEL_SETTINGS_ID,
    provider: input.provider,
    model,
    baseUrl,
    apiKey,
    updatedAt: new Date(),
  };
  const update = { provider: values.provider, model: values.model, baseUrl: values.baseUrl, apiKey: values.apiKey, updatedAt: values.updatedAt };

  if (usesNeonHttp(databaseUrl)) {
    const db = drizzleNeon(neon(databaseUrl));
    await db.insert(modelSettings).values(values).onConflictDoUpdate({ target: modelSettings.id, set: update });
  } else {
    const client = postgres(databaseUrl, { max: 1, prepare: false, idle_timeout: 20, connect_timeout: 10 });
    try {
      const db = drizzlePostgres(client);
      await db.insert(modelSettings).values(values).onConflictDoUpdate({ target: modelSettings.id, set: update });
    } finally {
      await client.end({ timeout: 5 }).catch(() => {});
    }
  }

  return { provider: input.provider, model, baseUrl, apiKey, updatedAt: values.updatedAt.toISOString() };
}

export async function clearDatabaseDefaultModelSettings(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) throw new Error("缺少 DATABASE_URL，无法删除平台默认模型");
  if (usesNeonHttp(databaseUrl)) {
    const db = drizzleNeon(neon(databaseUrl));
    await db.delete(modelSettings).where(eq(modelSettings.id, DEFAULT_MODEL_SETTINGS_ID));
  } else {
    const client = postgres(databaseUrl, { max: 1, prepare: false, idle_timeout: 20, connect_timeout: 10 });
    try {
      const db = drizzlePostgres(client);
      await db.delete(modelSettings).where(eq(modelSettings.id, DEFAULT_MODEL_SETTINGS_ID));
    } finally {
      await client.end({ timeout: 5 }).catch(() => {});
    }
  }
}
