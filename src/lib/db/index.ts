import { FileWorkspaceStore } from "./file-store";
import { PostgresWorkspaceStore } from "./postgres-store";
import { StorageConfigurationError, type WorkspaceStore } from "./store";

declare global {
  var __atomsWorkspaceStore: WorkspaceStore | undefined;
}

export function getWorkspaceStore(): WorkspaceStore {
  if (globalThis.__atomsWorkspaceStore) return globalThis.__atomsWorkspaceStore;

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl) {
    const store = new PostgresWorkspaceStore(databaseUrl);
    globalThis.__atomsWorkspaceStore = store;
    return store;
  }

  if (process.env.VERCEL === "1") {
    throw new StorageConfigurationError();
  }

  const store = new FileWorkspaceStore();
  globalThis.__atomsWorkspaceStore = store;
  return store;
}

export function getStorageMode(): "postgres" | "file" {
  if (process.env.DATABASE_URL?.trim()) return "postgres";
  if (process.env.VERCEL === "1") return "postgres";
  return "file";
}

export { StorageConfigurationError, StoreConflictError } from "./store";
export type { WorkspaceStore } from "./store";
