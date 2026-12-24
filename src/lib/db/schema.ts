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
