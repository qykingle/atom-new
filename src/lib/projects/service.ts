import { nanoid } from "nanoid";
import type {
  BuildPlan,
  BuildTask,
  Deployment,
  FileChange,
  Message,
  ProjectFile,
  ProjectType,
  ProviderName,
  SelectedElement,
  TaskStep,
  Version,
  WorkspaceState,
} from "@/lib/types";
import { getWorkspaceStore, StoreConflictError } from "@/lib/db";
import { buildSiteSpec, type SiteSpec } from "./content";
import { applyDeterministicEdit, buildDeterministicSpecSummary } from "./modifier";
import { renderSiteFiles } from "./templates";
import { runStaticChecks } from "./runtime-check";
import { languageFromPath, normalizeProjectPath, validateProjectFiles } from "@/lib/validation/paths";

export class ProjectNotFoundError extends Error {
  constructor() { super("项目不存在或无权访问"); this.name = "ProjectNotFoundError"; }
}

export class ProjectValidationError extends Error {
  constructor(message: string) { super(message); this.name = "ProjectValidationError"; }
}

export interface ServiceActor { ownerId: string; provider?: ProviderName; }

function now(): string { return new Date().toISOString(); }

function makeSteps(labels: string[]): TaskStep[] {
  return labels.map((label, index) => ({
    id: `step_${index + 1}_${nanoid(6)}`,
    label,
    status: index === 0 ? "running" : "pending",
    startedAt: index === 0 ? now() : undefined,
  }));
}

export function createTaskSteps(labels: string[]): TaskStep[] { return makeSteps(labels); }

export function advanceTaskStep(task: BuildTask, index: number, detail?: string): BuildTask {
  const steps = task.steps.map((step, i) => {
    if (i < index) return { ...step, status: "completed" as const, completedAt: step.completedAt ?? now() };
    if (i === index) return { ...step, status: "running" as const, detail, startedAt: step.startedAt ?? now() };
    return { ...step, status: "pending" as const };
  });
  return { ...task, steps };
}

export function finishTask(task: BuildTask, summary: string[], filesChanged: string[]): BuildTask {
  const completedAt = now();
  return {
    ...task,
    status: "completed",
    completedAt,
    filesChanged,
    resultSummary: summary,
    steps: task.steps.map((step) => ({ ...step, status: "completed", completedAt: step.completedAt ?? completedAt })),
  };
}

export function failTask(task: BuildTask, message: string): BuildTask {
  const completedAt = now();
  let marked = false;
  const steps = task.steps.map((step) => {
    if (!marked && step.status === "running") {
      marked = true;
      return { ...step, status: "failed" as const, detail: message, completedAt };
    }
    if (!marked && step.status === "pending") {
      marked = true;
      return { ...step, status: "failed" as const, detail: message, completedAt };
    }
    return step.status === "pending" ? { ...step, status: "cancelled" as const, completedAt } : step;
  });
  return { ...task, status: "failed", completedAt, error: message, steps };
}

export function createVersion(
  state: WorkspaceState,
  input: { name: string; summary: string; source: Version["source"]; changedFiles?: string[]; files?: Array<{ path: string; content: string }> },
): Version {
  const sourceFiles = input.files ?? state.files;
  const number = state.versions.reduce((max, version) => Math.max(max, version.number), 0) + 1;
  const validated = validateProjectFiles(sourceFiles);
  const runnable = validated.errors.length === 0 && runStaticChecks(sourceFiles).ok;
  return {
    id: `ver_${nanoid(12)}`,
    number,
    name: input.name,
    summary: input.summary,
    source: input.source,
    files: validated.files.map((file) => ({ path: file.path, content: file.content, language: file.language })),
    changedFiles: input.changedFiles ?? [],
    isRunnable: runnable,
    createdAt: now(),
  };
}

export function appendMessage(
  state: WorkspaceState,
  message: Omit<Message, "id" | "createdAt"> & { id?: string; createdAt?: string },
): Message {
  return { ...message, id: message.id ?? `msg_${nanoid(12)}`, createdAt: message.createdAt ?? now() };
}

export function bumpProject(state: WorkspaceState, patch: Partial<WorkspaceState["project"]>): WorkspaceState {
  return {
    ...state,
    project: {
      ...state.project,
      ...patch,
      revision: state.project.revision + 1,
      updatedAt: now(),
    },
  };
}

export function toProjectFile(path: string, content: string, source: ProjectFile["source"]): ProjectFile {
  return { path: normalizeProjectPath(path), content, language: languageFromPath(path), source, updatedAt: now() };
}

export function describeChangedPaths(before: Array<{ path: string; content: string }>, after: Array<{ path: string; content: string }>): string[] {
  const beforeMap = new Map(before.map((file) => [file.path, file.content]));
  const afterMap = new Map(after.map((file) => [file.path, file.content]));
  const changed: string[] = [];
  for (const [path, content] of afterMap) if (beforeMap.get(path) !== content) changed.push(path);
  for (const path of beforeMap.keys()) if (!afterMap.has(path)) changed.push(path);
  return changed.sort();
}

export async function loadWorkspace(projectId: string, ownerId: string): Promise<WorkspaceState> {
  const state = await getWorkspaceStore().get(projectId, ownerId);
  if (!state) throw new ProjectNotFoundError();
  return state;
}

export async function saveWorkspace(previous: WorkspaceState, next: WorkspaceState): Promise<void> {
  await getWorkspaceStore().update(previous.project.id, previous.project.ownerId, previous.project.revision, next);
}

export async function listProjects(ownerId: string) {
  return getWorkspaceStore().list(ownerId);
}

export function validateEditableFiles(files: Array<{ path: string; content: string }>): Array<{ path: string; content: string; language: string }> {
  const validated = validateProjectFiles(files);
  if (validated.errors.length > 0) throw new ProjectValidationError(validated.errors.join("；"));
  return validated.files;
}

export async function createProject(input: {
  ownerId: string;
  prompt: string;
  name?: string;
  projectType?: ProjectType;
  provider?: ProviderName;
  preset?: { spec: SiteSpec; files: Array<{ path: string; content: string }>; projectName: string; summary: string[]; assistantMessage: string; suggestions: string[] };
}): Promise<WorkspaceState> {
  const spec = input.preset?.spec ?? buildSiteSpec(input.prompt);
  if (input.projectType) spec.projectType = input.projectType;
  if (input.name) spec.brand = input.name;
  const generated = input.preset && !input.name && !input.projectType ? input.preset.files : renderSiteFiles(spec);
  const validation = runStaticChecks(generated);
  if (!validation.ok) throw new ProjectValidationError(validation.errors.join("；"));

  const createdAt = now();
  const checked = validateProjectFiles(generated);
  const files: ProjectFile[] = checked.files.map((file) => toProjectFile(file.path, file.content, "ai"));
  const projectId = `prj_${nanoid(12)}`;
  const stateWithoutVersion: WorkspaceState = {
    schemaVersion: 1,
    project: {
      id: projectId,
      ownerId: input.ownerId,
      description: spec.tagline,
      name: input.name?.trim() || input.preset?.projectName || spec.brand,
      prompt: input.prompt,
      projectType: spec.projectType,
      status: "ready",
      framework: "static-html",
      currentVersionId: null,
      revision: 0,
      publishedUrl: null,
      publishedAt: null,
      createdAt,
      updatedAt: createdAt,
    },
    files,
    messages: [],
    tasks: [],
    versions: [],
    deployments: [],
  };

  const taskId = `task_${nanoid(10)}`;
  const completedTask: BuildTask = finishTask(
    {
      id: taskId,
      prompt: input.prompt,
      status: "running",
      provider: input.provider ?? "mock",
      steps: createTaskSteps(["理解需求", "规划页面结构", "编写项目文件", "运行静态检查"]),
      filesChanged: [],
      resultSummary: [],
      error: null,
      createdAt,
      completedAt: null,
    },
    input.preset?.summary ?? buildDeterministicSpecSummary(spec),
    files.map((file) => file.path),
  );
  const assistantMessage = appendMessage(stateWithoutVersion, {
    role: "assistant",
    content: input.preset?.assistantMessage ?? `已完成「${stateWithoutVersion.project.name}」初版。\n\n我为你生成了可独立运行的 HTML/CSS/JS 项目，并完成移动端适配与基础交互。\n\n接下来可以直接在右侧预览，也可以继续用中文告诉我需要修改的地方。`,
    metadata: {
      taskId,
      provider: input.provider ?? "mock",
      filesChanged: files.map((file) => file.path),
      summary: completedTask.resultSummary,
      verification: "静态检查通过",
      suggestions: input.preset?.suggestions ?? ["把首页背景改成米白色", "把主按钮改成深棕色", "增加客户评价区块"],
      kind: "task_result",
    },
  });
  const initialVersion = createVersion(
    { ...stateWithoutVersion, messages: [assistantMessage], tasks: [completedTask] },
    { name: "初版网站", summary: "根据中文需求生成的完整首版", source: "ai", changedFiles: files.map((file) => file.path) },
  );
  const finalState: WorkspaceState = {
    ...stateWithoutVersion,
    messages: [appendMessage(stateWithoutVersion, { role: "user", content: input.prompt, metadata: { kind: "chat", provider: input.provider ?? "mock" } }), assistantMessage],
    tasks: [completedTask],
    versions: [initialVersion],
    project: { ...stateWithoutVersion.project, currentVersionId: initialVersion.id, revision: 1, updatedAt: createdAt },
  };
  await getWorkspaceStore().create(finalState);
  return finalState;
}

export async function renameProject(projectId: string, ownerId: string, patch: { name?: string; description?: string }): Promise<WorkspaceState> {
  const state = await loadWorkspace(projectId, ownerId);
  const next = bumpProject(state, patch);
  await saveWorkspace(state, next);
  return next;
}

export async function deleteProject(projectId: string, ownerId: string): Promise<void> {
  await getWorkspaceStore().remove(projectId, ownerId);
}

export async function applyFileOperation(input: {
  projectId: string;
  ownerId: string;
  path: string;
  content?: string;
  operation: "write" | "create" | "delete" | "rename";
  toPath?: string;
  saveVersion?: boolean;
}): Promise<{ state: WorkspaceState; changedFiles: string[] }> {
  const state = await loadWorkspace(input.projectId, input.ownerId);
  const from = normalizeProjectPath(input.path);
  let files = [...state.files];
  const changed: string[] = [];

  if (input.operation === "write" || input.operation === "create") {
    if (typeof input.content !== "string") throw new ProjectValidationError("缺少文件内容");
    validateEditableFiles([
      ...files.filter((file) => file.path !== from).map((file) => ({ path: file.path, content: file.content })),
      { path: from, content: input.content },
    ]);
    const existingIndex = files.findIndex((file) => file.path === from);
    if (input.operation === "create" && existingIndex >= 0) throw new ProjectValidationError("文件已存在");
    if (input.operation === "write" && existingIndex < 0) throw new ProjectValidationError("文件不存在，请先新建文件");
    const file = toProjectFile(from, input.content, "user");
    files = existingIndex >= 0 ? files.map((candidate) => candidate.path === from ? file : candidate) : [...files, file];
    changed.push(from);
  } else if (input.operation === "delete") {
    if (from === "index.html") throw new ProjectValidationError("不能删除入口文件 index.html");
    const target = files.find((file) => file.path === from);
    if (!target) throw new ProjectValidationError("文件不存在");
    files = files.filter((file) => file.path !== from);
    validateEditableFiles(files.map((file) => ({ path: file.path, content: file.content })));
    changed.push(from);
  } else {
    const to = normalizeProjectPath(input.toPath ?? "");
    if (files.some((file) => file.path === to)) throw new ProjectValidationError("目标文件名已存在");
    const source = files.find((file) => file.path === from);
    if (!source) throw new ProjectValidationError("文件不存在");
    files = files.map((file) => file.path === from ? { ...toProjectFile(to, file.content, "user"), language: languageFromPath(to) } : file);
    validateEditableFiles(files.map((file) => ({ path: file.path, content: file.content })));
    changed.push(from, to);
  }

  const validation = runStaticChecks(files.map((file) => ({ path: file.path, content: file.content })));
  const versions = [...state.versions];
  let currentVersionId = state.project.currentVersionId;
  if (input.saveVersion !== false) {
    const version = createVersion(state, { name: `手动保存 ${new Date().toLocaleString("zh-CN")}`, summary: `手动编辑 ${changed.join("、")}`, source: "user", changedFiles: changed, files: files.map((file) => ({ path: file.path, content: file.content })) });
    versions.push(version);
    currentVersionId = version.id;
  }
  const next: WorkspaceState = {
    ...state,
    files,
    versions,
    project: { ...state.project, status: validation.ok ? "ready" : "error", currentVersionId, revision: state.project.revision + 1, updatedAt: now() },
  };
  await saveWorkspace(state, next);
  return { state: next, changedFiles: changed };
}

export async function restoreVersion(projectId: string, ownerId: string, versionId: string): Promise<WorkspaceState> {
  const state = await loadWorkspace(projectId, ownerId);
  const target = state.versions.find((version) => version.id === versionId);
  if (!target) throw new ProjectValidationError("版本不存在");
  if (!target.isRunnable) throw new ProjectValidationError("该版本不可运行，不能回滚");
  const targetCheck = runStaticChecks(target.files);
  if (!targetCheck.ok) throw new ProjectValidationError(`该版本未通过运行检查，不能回滚：${targetCheck.errors.join("；")}`);
  validateEditableFiles(target.files);
  const backup = createVersion(state, {
    name: "回滚前自动备份",
    summary: `在恢复到「${target.name}」之前保存当前内容`,
    source: "rollback",
    changedFiles: state.files.map((file) => file.path),
  });
  const restoredVersion = createVersion({ ...state, versions: [...state.versions, backup] }, {
    name: `回滚至 #${target.number}`,
    summary: `恢复「${target.name}」的文件快照`,
    source: "rollback",
    changedFiles: target.files.map((file) => file.path),
    files: target.files,
  });
  const next: WorkspaceState = {
    ...state,
    files: target.files.map((file) => toProjectFile(file.path, file.content, "system")),
    versions: [...state.versions, backup, restoredVersion],
    project: { ...state.project, status: "ready", currentVersionId: restoredVersion.id, revision: state.project.revision + 1, updatedAt: now() },
  };
  await saveWorkspace(state, next);
  return next;
}

export async function createManualVersion(projectId: string, ownerId: string, name?: string): Promise<WorkspaceState> {
  const state = await loadWorkspace(projectId, ownerId);
  const version = createVersion(state, {
    name: name?.trim() || `手动版本 ${new Date().toLocaleString("zh-CN")}`,
    summary: "手动保存当前项目快照",
    source: "user",
    changedFiles: state.files.map((file) => file.path),
  });
  const next = { ...state, versions: [...state.versions, version], project: { ...state.project, currentVersionId: version.id, revision: state.project.revision + 1, updatedAt: now() } };
  await saveWorkspace(state, next);
  return next;
}

export async function applyPlanToWorkspace(input: {
  projectId: string;
  ownerId: string;
  taskId: string;
  prompt: string;
  plan: BuildPlan;
  summary: string[];
  reply: string;
  suggestions: string[];
  provider: ProviderName;
  selectedElement?: SelectedElement | null;
}): Promise<{ state: WorkspaceState; changedFiles: string[] }> {
  const state = await loadWorkspace(input.projectId, input.ownerId);
  const map = new Map(state.files.map((file) => [file.path, file.content]));
  for (const change of input.plan.operations) {
    const path = normalizeProjectPath(change.path);
    if (change.type === "delete") {
      if (path === "index.html") throw new ProjectValidationError("AI 不能删除入口文件 index.html");
      map.delete(path);
      continue;
    }
    if (typeof change.content !== "string") throw new ProjectValidationError(`缺少 ${path} 的内容`);
    map.set(path, change.content);
  }
  const nextFilesRaw = Array.from(map, ([path, content]) => ({ path, content }));
  const validated = validateEditableFiles(nextFilesRaw);
  const validation = runStaticChecks(validated);
  if (!validation.ok) throw new ProjectValidationError(`修改未通过检查：${validation.errors.join("；")}`);
  const beforeContent = state.files.map((file) => ({ path: file.path, content: file.content }));
  const changedFiles = describeChangedPaths(beforeContent, nextFilesRaw);
  if (changedFiles.length === 0) throw new ProjectValidationError("AI 没有产生任何文件变化");

  const source = "ai" as const;
  const files: ProjectFile[] = validated.map((file) => toProjectFile(file.path, file.content, source));
  const version = createVersion(state, {
    name: `AI 修改：${input.prompt.slice(0, 22)}`,
    summary: input.summary.join("；") || input.reply.slice(0, 80),
    source,
    changedFiles,
    files,
  });
  const assistantMessage = appendMessage(state, {
    role: "assistant",
    content: input.reply,
    metadata: {
      taskId: input.taskId,
      provider: input.provider,
      filesChanged: changedFiles,
      summary: input.summary,
      verification: validation.warnings.length ? `检查通过，有 ${validation.warnings.length} 条提示` : "静态检查通过",
      suggestions: input.suggestions,
      selectedElement: input.selectedElement ?? null,
      kind: "task_result",
    },
  });
  const tasks = state.tasks.map((task) => task.id === input.taskId
    ? finishTask(task, input.summary, changedFiles)
    : task);
  const next: WorkspaceState = {
    ...state,
    files,
    messages: [...state.messages, assistantMessage],
    tasks,
    versions: [...state.versions, version],
    project: { ...state.project, status: "ready", currentVersionId: version.id, revision: state.project.revision + 1, updatedAt: now() },
  };
  await saveWorkspace(state, next);
  return { state: next, changedFiles };
}

export function deterministicEditPlan(state: WorkspaceState, prompt: string, selectedElement?: SelectedElement | null): { plan: BuildPlan; summary: string[]; reply: string; suggestions: string[] } {
  const specSource = state.files.find((file) => file.path === "site.json")?.content;
  const spec = buildSiteSpec(state.project.prompt);
  if (specSource) {
    try {
      const parsed = JSON.parse(specSource) as { brand?: string; city?: string; industry?: string };
      if (parsed.brand) spec.brand = parsed.brand;
      if (parsed.city) spec.city = parsed.city;
      if (parsed.industry) spec.industry = parsed.industry;
    } catch { /* use generated spec */ }
  }
  const files = state.files.map((file) => ({ path: file.path, content: file.content }));
  const edit = applyDeterministicEdit(spec, files, selectedElement?.selector ? `${prompt} ${selectedElement.selector}` : prompt);
  const operations: FileChange[] = edit.files
    .filter((file) => state.files.find((old) => old.path === file.path)?.content !== file.content)
    .map((file) => ({ path: file.path, type: "write", content: file.content, reason: "根据对话修改项目文件" }));
  return {
    plan: {
      name: state.project.name,
      description: state.project.description,
      projectType: state.project.projectType,
      summary: edit.summary.join("；") || "未识别到可执行修改",
      operations,
      assistantMessage: edit.reply,
      suggestions: edit.suggestions,
    },
    summary: edit.summary,
    reply: edit.reply,
    suggestions: edit.suggestions,
  };
}

export function updateDeployment(state: WorkspaceState, deployment: Deployment): WorkspaceState {
  const exists = state.deployments.some((item) => item.id === deployment.id);
  return {
    ...state,
    deployments: exists ? state.deployments.map((item) => item.id === deployment.id ? deployment : item) : [deployment, ...state.deployments],
    project: {
      ...state.project,
      publishedUrl: deployment.status === "ready" ? deployment.url : state.project.publishedUrl,
      publishedAt: deployment.status === "ready" ? deployment.updatedAt : state.project.publishedAt,
      revision: state.project.revision + 1,
      updatedAt: now(),
    },
  };
}

export async function createSnapshotBeforePublish(
  projectId: string,
  ownerId: string,
  input?: { files?: Array<{ path: string; content: string }>; name?: string; summary?: string },
): Promise<WorkspaceState> {
  const state = await loadWorkspace(projectId, ownerId);
  const snapshotFiles = input?.files ?? state.files;
  const version = createVersion(state, {
    name: input?.name ?? "发布前快照",
    summary: input?.summary ?? "发布前自动保存的版本",
    source: "publish",
    changedFiles: snapshotFiles.map((file) => file.path),
    files: snapshotFiles,
  });
  if (!version.isRunnable) throw new ProjectValidationError("发布内容未通过运行检查，请先修复错误");
  const next = {
    ...state,
    versions: [...state.versions, version],
    project: {
      ...state.project,
      currentVersionId: input?.files ? state.project.currentVersionId : version.id,
      revision: state.project.revision + 1,
      updatedAt: now(),
    },
  };
  await saveWorkspace(state, next);
  return next;
}

export function stepsToTask(labels: string[]): TaskStep[] { return makeSteps(labels); }
export { StoreConflictError };

export async function updateTaskProgress(
  projectId: string,
  ownerId: string,
  taskId: string,
  updater: (task: BuildTask, state: WorkspaceState) => BuildTask,
): Promise<WorkspaceState> {
  const state = await loadWorkspace(projectId, ownerId);
  const task = state.tasks.find((item) => item.id === taskId);
  if (!task) throw new ProjectValidationError("任务不存在");
  if (task.status === "cancelled" || task.status === "completed" || task.status === "failed") return state;
  const nextTask = updater(task, state);
  const next = bumpProject({ ...state, tasks: state.tasks.map((item) => item.id === taskId ? nextTask : item) }, {});
  await saveWorkspace(state, next);
  return next;
}

export async function completeTaskWithoutChanges(input: {
  projectId: string;
  ownerId: string;
  taskId: string;
  reply: string;
  suggestions: string[];
  provider: ProviderName;
  selectedElement?: SelectedElement | null;
  note?: string;
}): Promise<WorkspaceState> {
  const state = await loadWorkspace(input.projectId, input.ownerId);
  const task = state.tasks.find((item) => item.id === input.taskId);
  if (!task) throw new ProjectValidationError("任务不存在");
  if (task.status === "cancelled") return state;
  const assistantMessage = appendMessage(state, {
    role: "assistant",
    content: input.reply,
    metadata: {
      taskId: input.taskId,
      provider: input.provider,
      filesChanged: [],
      summary: [],
      verification: input.note ?? "未修改任何文件",
      suggestions: input.suggestions,
      selectedElement: input.selectedElement ?? null,
      kind: "task_result",
    },
  });
  const next: WorkspaceState = {
    ...state,
    messages: [...state.messages, assistantMessage],
    tasks: state.tasks.map((item) => item.id === input.taskId ? finishTask(item, [], []) : item),
    project: { ...state.project, revision: state.project.revision + 1, updatedAt: now() },
  };
  await saveWorkspace(state, next);
  return next;
}

export async function markTaskFailed(input: {
  projectId: string;
  ownerId: string;
  taskId: string;
  message: string;
}): Promise<WorkspaceState> {
  const state = await loadWorkspace(input.projectId, input.ownerId);
  const task = state.tasks.find((item) => item.id === input.taskId);
  if (!task || task.status === "cancelled" || task.status === "completed") return state;
  const failed = failTask(task, input.message);
  const assistantMessage = appendMessage(state, {
    role: "assistant",
    content: `这次修改没有完成：${input.message}\n\n原项目文件保持不变，你可以调整指令后重试。`,
    metadata: { taskId: input.taskId, filesChanged: [], kind: "system", verification: "失败，未修改项目文件" },
  });
  const next = bumpProject({ ...state, tasks: state.tasks.map((item) => item.id === input.taskId ? failed : item), messages: [...state.messages, assistantMessage] }, { status: state.project.status });
  await saveWorkspace(state, next);
  return next;
}

export async function cancelBuildTask(projectId: string, ownerId: string, taskId: string): Promise<WorkspaceState> {
  const state = await loadWorkspace(projectId, ownerId);
  const task = state.tasks.find((item) => item.id === taskId);
  if (!task) throw new ProjectValidationError("任务不存在");
  if (["completed", "failed", "cancelled"].includes(task.status)) throw new ProjectValidationError("该任务已经结束，无法取消");
  const completedAt = now();
  const cancelled: BuildTask = {
    ...task,
    status: "cancelled",
    completedAt,
    error: "用户已停止任务",
    steps: task.steps.map((step) => step.status === "pending" || step.status === "running"
      ? { ...step, status: "cancelled", completedAt }
      : step),
  };
  const next = bumpProject({ ...state, tasks: state.tasks.map((item) => item.id === taskId ? cancelled : item) }, {});
  await saveWorkspace(state, next);
  return next;
}
