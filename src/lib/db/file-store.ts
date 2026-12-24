import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { ProjectSummary, WorkspaceState } from "@/lib/types";
import { StoreConflictError, summarizeState, type WorkspaceStore } from "./store";

interface FileData {
  version: 1;
  projects: Record<string, { ownerId: string; revision: number; state: WorkspaceState }>;
}

let mutationQueue: Promise<unknown> = Promise.resolve();

function serialize<T>(operation: () => Promise<T>): Promise<T> {
  const next = mutationQueue.then(operation, operation);
  mutationQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

export class FileWorkspaceStore implements WorkspaceStore {
  readonly kind = "file" as const;
  private readonly filePath: string;

  constructor(filePath = process.env.ATOMS_LOCAL_DATA_FILE ?? path.join(process.cwd(), ".data", "atoms-workspace.json")) {
    this.filePath = filePath;
  }

  private async read(): Promise<FileData> {
    try {
      const raw = await readFile(this.filePath, "utf8");
      const parsed = JSON.parse(raw) as FileData;
      if (parsed?.version === 1 && parsed.projects) return parsed;
    } catch {
      // Missing or malformed local files are initialized lazily.
    }
    return { version: 1, projects: {} };
  }

  private async write(data: FileData): Promise<void> {
    await mkdir(path.dirname(this.filePath), { recursive: true });
    const tempFile = `${this.filePath}.${process.pid}.${randomUUID()}.tmp`;
    await writeFile(tempFile, JSON.stringify(data, null, 2), "utf8");
    await rename(tempFile, this.filePath);
  }

  async list(ownerId: string): Promise<ProjectSummary[]> {
    const data = await this.read();
    return Object.values(data.projects)
      .filter((entry) => entry.ownerId === ownerId)
      .map((entry) => summarizeState(entry.state))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async get(id: string, ownerId: string): Promise<WorkspaceState | null> {
    const data = await this.read();
    const entry = data.projects[id];
    if (!entry || entry.ownerId !== ownerId) return null;
    return entry.state;
  }

  async create(state: WorkspaceState): Promise<void> {
    await serialize(async () => {
      const data = await this.read();
      if (data.projects[state.project.id]) throw new StoreConflictError();
      data.projects[state.project.id] = {
        ownerId: state.project.ownerId,
        revision: state.project.revision,
        state,
      };
      await this.write(data);
    });
  }

  async update(id: string, ownerId: string, expectedRevision: number, nextState: WorkspaceState): Promise<void> {
    await serialize(async () => {
      const data = await this.read();
      const entry = data.projects[id];
      if (!entry || entry.ownerId !== ownerId || entry.revision !== expectedRevision) {
        throw new StoreConflictError();
      }
      data.projects[id] = {
        ownerId,
        revision: nextState.project.revision,
        state: nextState,
      };
      await this.write(data);
    });
  }

  async remove(id: string, ownerId: string): Promise<void> {
    await serialize(async () => {
      const data = await this.read();
      const entry = data.projects[id];
      if (!entry || entry.ownerId !== ownerId) return;
      delete data.projects[id];
      await this.write(data);
    });
  }
}
