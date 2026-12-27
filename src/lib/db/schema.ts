import { index, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import type { WorkspaceState } from "@/lib/types";

/**
 * The workspace is stored as an aggregate document because a project is always
 * opened, generated, snapshotted and rolled back as a single unit. PostgreSQL
 * still owns ownership, listing, optimistic concurrency and durable storage.
 */
export const projects = pgTable(
  "projects",
  {
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    name: text("name").notNull(),
    revision: integer("revision").notNull().default(1),
    state: jsonb("state").$type<WorkspaceState>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull(),
  },
  (table) => [index("projects_owner_updated_idx").on(table.ownerId, table.updatedAt)],
);

export type ProjectRow = typeof projects.$inferSelect;
export type NewProjectRow = typeof projects.$inferInsert;

/**
 * 平台默认模型配置：单行 id="default"。API Key 只在服务端读取，
 * 所有设置接口和状态接口只返回 provider/model/baseUrl 等元信息。
 */
export const modelSettings = pgTable(
  "model_settings",
  {
    id: text("id").primaryKey(),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    baseUrl: text("base_url").notNull().default(""),
    apiKey: text("api_key").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull(),
  },
);

export type ModelSettingsRow = typeof modelSettings.$inferSelect;
export type NewModelSettingsRow = typeof modelSettings.$inferInsert;
