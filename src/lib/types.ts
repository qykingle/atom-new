export type ProjectType = "company_site" | "landing_page" | "web_app";
export type GenerationMode = "template" | "freeform";
export type CreativeKind = "website" | "app" | "game" | "slides" | "other";

export type ProjectStatus = "draft" | "ready" | "error";

export type FileSource = "ai" | "user" | "system";

export type TaskStatus =
  | "queued"
  | "analyzing"
  | "planning"
  | "writing"
  | "running"
  | "rendering"
  | "completed"
  | "failed"
  | "cancelled"
  | "needs_confirmation";

export type ProviderName = "openai" | "gateway";

export type TaskStepStatus = "pending" | "running" | "completed" | "failed" | "cancelled";

export interface TaskStep {
  id: string;
  label: string;
  detail?: string;
  status: TaskStepStatus;
  startedAt?: string;
  completedAt?: string;
}

export interface Project {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  prompt: string;
  projectType: ProjectType;
  status: ProjectStatus;
  framework: "static-html" | "react-vite-mantine";
  /** 需求不明确时走模板；明确要求游戏/幻灯片/自定义交互时由模型自由发挥。 */
  generationMode?: GenerationMode;
  creativeKind?: CreativeKind;
  currentVersionId: string | null;
  revision: number;
  publishedUrl: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** API 响应中的项目对象：保留共享业务字段，但不向浏览器暴露内部访客标识。 */
export type PublicProject = Omit<Project, "ownerId">;

export interface ProjectFile {
  path: string;
  content: string;
  language: string;
  source: FileSource;
  updatedAt: string;
}

export type MessageRole = "user" | "assistant" | "system";

export interface MessageMetadata {
  taskId?: string;
  provider?: ProviderName;
  filesChanged?: string[];
  summary?: string[];
  verification?: string;
  suggestions?: string[];
  selectedElement?: SelectedElement | null;
  kind?: "chat" | "task_result" | "system";
}

export interface Message {
  id: string;
  role: MessageRole;
  content: string;
  metadata: MessageMetadata;
  createdAt: string;
}

export interface BuildTask {
  id: string;
  prompt: string;
  status: TaskStatus;
  provider: ProviderName;
  steps: TaskStep[];
  filesChanged: string[];
  resultSummary: string[];
  error: string | null;
  /** 模型当前一轮的思考文本，便于用户查看生成过程。 */
  reasoning?: string | null;
  /** 本轮思考属于哪个模型或哪次自动修复。 */
  reasoningLabel?: string;
  /** 之前轮次的思考（候选模型失败、自动修复、重试），避免后一轮覆盖前一轮。 */
  reasoningHistory?: Array<{ label: string; text: string }>;
  /** 生成前 AI 对真实问题的一句话分析。 */
  problemSummary?: string;
  /** 由问题分析推导出来的具体需求；生成时也会一并带给模型。 */
  requirements?: string[];
  /** 需求分析已完成并落库；等待客户端再发一次独立请求继续写代码/校验。 */
  awaitingStage?: "generate" | null;
  /** 需求分析给出的简短设计方向，续跑时一起带进提示词。 */
  designNotes?: string;
  createdAt: string;
  completedAt: string | null;
}

export type VersionSource = "ai" | "user" | "publish" | "rollback";

export interface VersionFile {
  path: string;
  content: string;
  language: string;
}

export interface Version {
  id: string;
  number: number;
  name: string;
  summary: string;
  source: VersionSource;
  files: VersionFile[];
  changedFiles: string[];
  isRunnable: boolean;
  createdAt: string;
}

export interface Deployment {
  id: string;
  provider: "vercel";
  status: "queued" | "building" | "ready" | "error";
  url: string | null;
  externalId: string | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceState {
  schemaVersion: 1;
  project: Project;
  files: ProjectFile[];
  messages: Message[];
  tasks: BuildTask[];
  versions: Version[];
  deployments: Deployment[];
}

export type PublicWorkspaceState = Omit<WorkspaceState, "project"> & { project: PublicProject };

export interface ProjectSummary {
  id: string;
  name: string;
  description: string;
  projectType: ProjectType;
  status: ProjectStatus;
  generationMode?: GenerationMode;
  creativeKind?: CreativeKind;
  publishedUrl: string | null;
  fileCount: number;
  updatedAt: string;
  createdAt: string;
  isSample?: boolean;
}

export interface SelectedElement {
  tag: string;
  id: string | null;
  classes: string[];
  text: string;
  selector: string;
}

export interface FileChange {
  path: string;
  type: "write" | "delete";
  content?: string;
  reason?: string;
}

export interface BuildPlan {
  name: string;
  description: string;
  projectType: ProjectType;
  summary: string;
  operations: FileChange[];
  assistantMessage: string;
  suggestions: string[];
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
}
