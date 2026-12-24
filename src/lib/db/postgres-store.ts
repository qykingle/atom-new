import { neon } from "@neondatabase/serverless";
import { and, desc, eq } from "drizzle-orm";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import type { ProjectSummary, WorkspaceState } from "@/lib/types";
import { projects } from "./schema";
import { StoreConflictError, summarizeState, type WorkspaceStore } from "./store";

interface StoredRow {
  id: string;
  ownerId: string;
  name: string;
  revision: number;
  state: WorkspaceState;
  createdAt: Date;
  updatedAt: Date;
}

interface QueryAdapter {
  list(ownerId: string): Promise<StoredRow[]>;
  find(id: string, ownerId: string): Promise<StoredRow | null>;
  insert(row: StoredRow): Promise<void>;
  update(id: string, ownerId: string, expectedRevision: number, row: StoredRow): Promise<StoredRow | null>;
  remove(id: string, ownerId: string): Promise<void>;
}

function createNeonAdapter(connectionString: string): QueryAdapter {
  const db = drizzleNeon(neon(connectionString));
  return {
    async list(ownerId) {
      return db.select().from(projects).where(eq(projects.ownerId, ownerId)).orderBy(desc(projects.updatedAt));
    },
    async find(id, ownerId) {
      const rows = await db.select().from(projects).where(and(eq(projects.id, id), eq(projects.ownerId, ownerId))).limit(1);
      return rows[0] ?? null;
    },
    async insert(row) {
      await db.insert(projects).values(row);
    },
    async update(id, ownerId, expectedRevision, row) {
      const rows = await db
        .update(projects)
        .set({ name: row.name, revision: row.revision, state: row.state, updatedAt: row.updatedAt })
        .where(and(eq(projects.id, id), eq(projects.ownerId, ownerId), eq(projects.revision, expectedRevision)))
        .returning();
      return rows[0] ?? null;
    },
    async remove(id, ownerId) {
      await db.delete(projects).where(and(eq(projects.id, id), eq(projects.ownerId, ownerId)));
    },
  };
}

function createPostgresJsAdapter(connectionString: string): QueryAdapter {
  const client = postgres(connectionString, { max: 1, prepare: false, idle_timeout: 20, connect_timeout: 10 });
  const db = drizzlePostgres(client);
  return {
    async list(ownerId) {
      return db.select().from(projects).where(eq(projects.ownerId, ownerId)).orderBy(desc(projects.updatedAt));
    },
    async find(id, ownerId) {
      const rows = await db.select().from(projects).where(and(eq(projects.id, id), eq(projects.ownerId, ownerId))).limit(1);
      return rows[0] ?? null;
    },
    async insert(row) {
      await db.insert(projects).values(row);
    },
    async update(id, ownerId, expectedRevision, row) {
      const rows = await db
        .update(projects)
        .set({ name: row.name, revision: row.revision, state: row.state, updatedAt: row.updatedAt })
        .where(and(eq(projects.id, id), eq(projects.ownerId, ownerId), eq(projects.revision, expectedRevision)))
        .returning();
      return rows[0] ?? null;
    },
    async remove(id, ownerId) {
      await db.delete(projects).where(and(eq(projects.id, id), eq(projects.ownerId, ownerId)));
    },
  };
}

export class PostgresWorkspaceStore implements WorkspaceStore {
  readonly kind = "postgres" as const;
  private readonly adapter: QueryAdapter;

  constructor(connectionString: string) {
    const useNeonHttp = /neon\.tech|neon\.build/i.test(connectionString) && process.env.DB_DRIVER !== "postgres-js";
    this.adapter = useNeonHttp ? createNeonAdapter(connectionString) : createPostgresJsAdapter(connectionString);
  }

  async list(ownerId: string): Promise<ProjectSummary[]> {
    const rows = await this.adapter.list(ownerId);
    return rows.map((row) => summarizeState(row.state));
  }

  async get(id: string, ownerId: string): Promise<WorkspaceState | null> {
    const row = await this.adapter.find(id, ownerId);
    return row?.state ?? null;
  }

  async create(state: WorkspaceState): Promise<void> {
    const now = new Date();
    try {
      await this.adapter.insert({
        id: state.project.id,
        ownerId: state.project.ownerId,
        name: state.project.name,
        revision: state.project.revision,
        state,
        createdAt: now,
        updatedAt: now,
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new StoreConflictError();
      throw error;
    }
  }

  async update(id: string, ownerId: string, expectedRevision: number, nextState: WorkspaceState): Promise<void> {
    const updated = await this.adapter.update(id, ownerId, expectedRevision, {
      id,
      ownerId,
      name: nextState.project.name,
      revision: nextState.project.revision,
      state: nextState,
      createdAt: new Date(nextState.project.createdAt),
      updatedAt: new Date(nextState.project.updatedAt),
    });
    if (!updated) throw new StoreConflictError();
  }

  async remove(id: string, ownerId: string): Promise<void> {
    await this.adapter.remove(id, ownerId);
  }
}

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = "code" in error ? String(error.code) : "";
  return code === "23505";
}
