import type { ProjectSummary, WorkspaceState } from "@/lib/types";

export interface WorkspaceStore {
  readonly kind: "postgres" | "file";
  list(ownerId: string): Promise<ProjectSummary[]>;
  get(id: string, ownerId: string): Promise<WorkspaceState | null>;
  create(state: WorkspaceState): Promise<void>;
  update(id: string, ownerId: string, expectedRevision: number, nextState: WorkspaceState): Promise<void>;
  remove(id: string, ownerId: string): Promise<void>;
}

export class StoreConflictError extends Error {
  constructor() {
    super("项目已被另一个请求更新，请刷新后重试");
    this.name = "StoreConflictError";
  }
}

export class StorageConfigurationError extends Error {
  constructor(message = "生产环境缺少 DATABASE_URL，请先配置 PostgreSQL（推荐 Neon）后重新部署") {
    super(message);
    this.name = "StorageConfigurationError";
  }
}

export function summarizeState(state: WorkspaceState): ProjectSummary {
  return {
    id: state.project.id,
    name: state.project.name,
    description: state.project.description,
    projectType: state.project.projectType,
    status: state.project.status,
    generationMode: state.project.generationMode,
    creativeKind: state.project.creativeKind,
    publishedUrl: state.project.publishedUrl,
    fileCount: state.files.length,
    createdAt: state.project.createdAt,
    updatedAt: state.project.updatedAt,
  };
}
