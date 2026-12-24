import { nanoid } from "nanoid";
import type { BuildTask, CreativeKind, GenerationMode, Message, ProjectType, WorkspaceState } from "@/lib/types";
import { getWorkspaceStore } from "@/lib/db";
import { generateSite, type GeneratedSite, type GenerationProgress } from "@/lib/ai/build-site";
import { generateFreeformSite, type GeneratedFreeform } from "@/lib/ai/freeform";
import { ModelRequestError, resolveProvider } from "@/lib/ai/provider";
import { analyzeGenerationRequirements } from "@/lib/ai/requirement-analysis";
import { validateProjectFiles } from "@/lib/validation/paths";
import { inferProjectType } from "./content";
import { classifyGenerationRoute } from "./generation-route";
import { runStaticChecks } from "./runtime-check";
import { renderSiteFiles } from "./templates";
import {
  advanceTaskStep,
  appendMessage,
  bumpProject,
  createTaskSteps,
  createVersion,
  failTask,
  finishTask,
  loadWorkspace,
  ProjectValidationError,
  saveWorkspace,
  toProjectFile,
  updateTaskProgress,
} from "./service";

const GENERATION_STEPS = ["理解需求", "规划页面结构", "编写项目文件", "检查并验证页面渲染"];
const IN_PROGRESS = new Set(["queued", "analyzing", "planning", "writing", "running", "rendering"]);

function now(): string {
  return new Date().toISOString();
}

function isInProgress(task: BuildTask): boolean {
  return IN_PROGRESS.has(task.status);
}

function provisionalName(prompt: string, name?: string): string {
  if (name?.trim()) return name.trim();
  const text = prompt.replace(/\s+/g, " ").trim();
  return text.length > 24 ? `${text.slice(0, 24)}…` : text;
}

function makeGenerationTask(prompt: string, provider: BuildTask["provider"]): BuildTask {
  return {
    id: `task_${nanoid(10)}`,
    prompt,
    status: "analyzing",
    provider,
    steps: createTaskSteps(GENERATION_STEPS),
    filesChanged: [],
    resultSummary: [],
    error: null,
    createdAt: now(),
    completedAt: null,
  };
}

/**
 * 先把项目落成一个没有文件的草稿，让页面可以立即打开并显示生成进度。
 * 真正的模型调用在 runProjectGeneration 中异步完成。
 */
export async function createDraftProject(input: {
  ownerId: string;
  prompt: string;
  name?: string;
  projectType?: ProjectType;
  creativeKind?: CreativeKind;
}): Promise<WorkspaceState> {
  const resolved = await resolveProvider();
  const createdAt = now();
  const inferredType = input.projectType ?? inferProjectType(input.prompt);
  const route = input.creativeKind
    ? { mode: "freeform" as const, kind: input.creativeKind, reason: "用户选择了创作类型，采用自由生成" }
    : classifyGenerationRoute(input.prompt, inferredType);
  const task = makeGenerationTask(input.prompt, resolved.name);
  const userMessage: Message = {
    id: `msg_${nanoid(12)}`,
    role: "user",
    content: input.prompt,
    metadata: { kind: "chat", provider: resolved.name },
    createdAt,
  };
  const state: WorkspaceState = {
    schemaVersion: 1,
    project: {
      id: `prj_${nanoid(12)}`,
      ownerId: input.ownerId,
      description: "",
      name: provisionalName(input.prompt, input.name),
      prompt: input.prompt,
      projectType: route.mode === "freeform" ? "web_app" : inferredType,
      status: "draft",
      framework: "react-vite-mantine",
      generationMode: route.mode,
      creativeKind: route.kind,
      currentVersionId: null,
      revision: 1,
      publishedUrl: null,
      publishedAt: null,
      createdAt,
      updatedAt: createdAt,
    },
    files: [],
    messages: [userMessage],
    tasks: [task],
    versions: [],
    deployments: [],
  };
  await getWorkspaceStore().create(state);
  return state;
}

function buildCompletedState(
  state: WorkspaceState,
  taskId: string,
  input: { prompt: string; name?: string },
  generated: GeneratedSite,
): WorkspaceState {
  const name = input.name?.trim();
  const spec = name ? { ...generated.spec, brand: name } : generated.spec;
  const rawFiles = name ? renderSiteFiles(spec) : generated.files;
  const validation = runStaticChecks(rawFiles);
  if (!validation.ok) throw new ProjectValidationError(validation.errors.join("；"));
  const checked = validateProjectFiles(rawFiles);
  if (checked.errors.length > 0) throw new ProjectValidationError(checked.errors.join("；"));
  const files = checked.files.map((file) => toProjectFile(file.path, file.content, "ai"));
  const task = state.tasks.find((item) => item.id === taskId);
  if (!task) throw new ProjectValidationError("生成任务不存在");
  const completedTask = finishTask(
    { ...task, reasoning: generated.reasoning ?? task.reasoning ?? null },
    generated.summary,
    files.map((file) => file.path),
  );
  const version = createVersion(state, {
    name: "初版网站",
    summary: "根据中文需求生成的完整首版",
    source: "ai",
    changedFiles: files.map((file) => file.path),
    files: files.map((file) => ({ path: file.path, content: file.content })),
  });
  const assistantMessage = appendMessage(state, {
    role: "assistant",
    content: generated.assistantMessage || `已完成「${state.project.name}」初版。\n\n我为你生成了可独立运行的 HTML/CSS/JS 项目，并完成移动端适配与基础交互。\n\n接下来可以直接在右侧预览，也可以继续用中文告诉我需要修改的地方。`,
    metadata: {
      taskId,
      provider: generated.provider,
      filesChanged: files.map((file) => file.path),
      summary: completedTask.resultSummary,
      verification: "静态检查与页面渲染通过",
      suggestions: generated.suggestions,
      kind: "task_result",
    },
  });
  return {
    ...state,
    files,
    messages: [...state.messages, assistantMessage],
    tasks: state.tasks.map((item) => item.id === taskId ? completedTask : item),
    versions: [...state.versions, version],
    project: {
      ...state.project,
      name: name || generated.projectName || generated.spec.brand,
      description: generated.spec.tagline,
      projectType: generated.spec.projectType,
      status: "ready",
      generationMode: "template",
      creativeKind: "website",
      currentVersionId: version.id,
      revision: state.project.revision + 1,
      updatedAt: now(),
    },
  };
}

async function markGenerationFailed(
  projectId: string,
  ownerId: string,
  taskId: string,
  message: string,
  reasoning?: string | null,
): Promise<WorkspaceState> {
  const state = await loadWorkspace(projectId, ownerId);
  const task = state.tasks.find((item) => item.id === taskId);
  if (!task || !isInProgress(task)) return state;
  const failedTask = { ...failTask(task, message), reasoning: reasoning ?? task.reasoning ?? null };
  const next = bumpProject(
    { ...state, tasks: state.tasks.map((item) => item.id === taskId ? failedTask : item) },
    { status: "error" },
  );
  await saveWorkspace(state, next);
  return next;
}

function buildFreeformCompletedState(
  state: WorkspaceState,
  taskId: string,
  input: { prompt: string; name?: string },
  generated: GeneratedFreeform,
  kind: NonNullable<WorkspaceState["project"]["creativeKind"]>,
): WorkspaceState {
  const validation = runStaticChecks(generated.files);
  if (!validation.ok) throw new ProjectValidationError(validation.errors.join("；"));
  const checked = validateProjectFiles(generated.files);
  if (checked.errors.length > 0) throw new ProjectValidationError(checked.errors.join("；"));
  const files = checked.files.map((file) => toProjectFile(file.path, file.content, "ai"));
  const task = state.tasks.find((item) => item.id === taskId);
  if (!task) throw new ProjectValidationError("生成任务不存在");
  const summary = generated.summary.length ? generated.summary : ["按需求自由生成网页作品"];
  const completedTask = finishTask(task, summary, files.map((file) => file.path));
  const version = createVersion(state, {
    name: `自由生成：${input.prompt.slice(0, 18)}`,
    summary: summary.join("；") || "按需求自由生成的网页作品",
    source: "ai",
    changedFiles: files.map((file) => file.path),
    files: files.map((file) => ({ path: file.path, content: file.content })),
  });
  const assistantMessage = appendMessage(state, {
    role: "assistant",
    content:
      generated.assistantMessage ||
      "已按你的需求自由生成一个可运行的作品，没有套用固定站点模板。可以在右侧直接预览和操作。",
    metadata: {
      taskId,
      provider: generated.provider,
      filesChanged: files.map((file) => file.path),
      summary,
      verification: "自由生成 · 静态检查与页面渲染通过",
      suggestions: generated.suggestions,
      kind: "task_result",
    },
  });
  return {
    ...state,
    files,
    messages: [...state.messages, assistantMessage],
    tasks: state.tasks.map((item) => (item.id === taskId ? completedTask : item)),
    versions: [...state.versions, version],
    project: {
      ...state.project,
      name: input.name?.trim() || state.project.name,
      description: generated.description,
      projectType: "web_app",
      status: "ready",
      generationMode: "freeform",
      creativeKind: kind,
      currentVersionId: version.id,
      revision: state.project.revision + 1,
      updatedAt: now(),
    },
  };
}

export async function runProjectGeneration(input: {
  projectId: string;
  ownerId: string;
  taskId: string;
  prompt: string;
  name?: string;
  projectType?: ProjectType;
  /** 分阶段运行：requirements 只做分析并落库；body 复用已存需求继续生成与校验。默认 full 兼容旧调用。 */
  phase?: "requirements" | "body" | "full";
}): Promise<WorkspaceState> {
  let state = await loadWorkspace(input.projectId, input.ownerId);
  const initialTask = state.tasks.find((task) => task.id === input.taskId);
  if (!initialTask || !isInProgress(initialTask)) return state;

  try {
    const fallbackRoute = classifyGenerationRoute(input.prompt, input.projectType ?? state.project.projectType);
    let generationMode = state.project.generationMode ?? fallbackRoute.mode;
    let creativeKind = state.project.creativeKind ?? fallbackRoute.kind;

    state = await updateTaskProgress(input.projectId, input.ownerId, input.taskId, (task) =>
      advanceTaskStep(
        task,
        1,
        "正在分析真实问题并拆解页面需求…",
      ),
    );
    const planningTask = state.tasks.find((task) => task.id === input.taskId);
    if (!planningTask || !isInProgress(planningTask)) return state;

    const phase = input.phase ?? "full";
    let targetProjectType = state.project.projectType;
    let analysisForPrompt: { problem: string; requirements: string[]; designNotes?: string } | null = null;

    if (phase === "body") {
      if (initialTask.problemSummary || initialTask.requirements?.length) {
        analysisForPrompt = {
          problem: initialTask.problemSummary ?? "",
          requirements: initialTask.requirements ?? [],
          designNotes: initialTask.designNotes,
        };
      }
    } else {
      state = await updateTaskProgress(input.projectId, input.ownerId, input.taskId, (task) =>
        advanceTaskStep(
          task,
          1,
          "正在分析真实问题并拆解页面需求…",
        ),
      );
      const planningTask = state.tasks.find((task) => task.id === input.taskId);
      if (!planningTask || !isInProgress(planningTask)) return state;

      let analysis = null as Awaited<ReturnType<typeof analyzeGenerationRequirements>> | null;
      try {
        analysis = await analyzeGenerationRequirements({
          prompt: input.prompt,
          projectType: input.projectType ?? state.project.projectType,
          creativeKind: generationMode === "freeform" ? creativeKind : undefined,
        });
      } catch (error) {
        console.warn(`[atoms] 生成前需求分析失败，沿用原路由：${error instanceof Error ? error.message.slice(0, 120) : "未知错误"}`);
      }
      const analysisResult = analysis;
      if (analysisResult) {
        if (generationMode === "template" && analysisResult.recommendedMode === "freeform") {
          generationMode = "freeform";
          creativeKind = analysisResult.creativeKind;
        } else if (generationMode === "template") {
          targetProjectType = analysisResult.projectType;
          creativeKind = "website";
        } else if (creativeKind === "website") {
          creativeKind = analysisResult.creativeKind;
        }
        state = await updateTaskProgress(input.projectId, input.ownerId, input.taskId, (task) => {
          if (!isInProgress(task)) return task;
          return {
            ...task,
            problemSummary: analysisResult.problem,
            requirements: analysisResult.requirements,
            designNotes: analysisResult.designNotes,
            steps: task.steps.map((step, index) =>
              index === 1
                ? { ...step, detail: `已完成问题分析：${analysisResult.requirements.length} 条需求，正在生成…` }
                : step,
            ),
          };
        });
        const routeSnapshot = await loadWorkspace(input.projectId, input.ownerId);
        const routeUpdated: WorkspaceState = {
          ...routeSnapshot,
          project: {
            ...routeSnapshot.project,
            generationMode: generationMode as GenerationMode,
            creativeKind,
            projectType: generationMode === "template" ? targetProjectType : "web_app",
          },
        };
        await saveWorkspace(routeSnapshot, routeUpdated);
        state = routeUpdated;
      }
      analysisForPrompt = analysisResult;

      if (phase === "requirements") {
        return await updateTaskProgress(input.projectId, input.ownerId, input.taskId, (task) => {
          if (!isInProgress(task)) return task;
          return {
            ...task,
            awaitingStage: "generate",
            steps: task.steps.map((step, index) =>
              index === 1 ? { ...step, detail: "需求分析完成，等待生成页面…" } : step,
            ),
          };
        });
      }
    }

    const analysisText = analysisForPrompt
      ? `\n\n【问题分析与必须满足的需求】\n${analysisForPrompt.problem}\n${analysisForPrompt.requirements.map((item, index) => `${index + 1}. ${item}`).join("\n")}${analysisForPrompt.designNotes ? `\n设计方向：${analysisForPrompt.designNotes}` : ""}`
      : "";
    const generationPrompt = `${input.prompt}${analysisText}`;

    let generated: GeneratedSite | null = null;
    let generatedFreeform: GeneratedFreeform | null = null;
    let fallbackNotice: string | null = null;

    const onTemplateProgress = async (progress: GenerationProgress) => {
      await updateTaskProgress(input.projectId, input.ownerId, input.taskId, (task) => {
        if (!isInProgress(task)) return task;
        return {
          ...task,
          ...(progress.reasoning !== undefined ? { reasoning: progress.reasoning } : {}),
          steps: progress.detail
            ? task.steps.map((step, index) =>
                index === 1 && step.status === "running" ? { ...step, detail: progress.detail ?? undefined } : step,
              )
            : task.steps,
        };
      });
    };

    if (generationMode === "freeform") {
      try {
        generatedFreeform = await generateFreeformSite({
          prompt: generationPrompt,
          name: state.project.name,
          kind: creativeKind,
          onProgress: async (message, phase) => {
            await updateTaskProgress(input.projectId, input.ownerId, input.taskId, (task) => {
              if (!isInProgress(task)) return task;
              const runningIndex = task.steps.findIndex((step) => step.status === "running");
              const targetIndex = phase === "write" ? 2 : phase === "verify" ? 3 : 1;
              if (targetIndex > runningIndex) return advanceTaskStep(task, targetIndex, message);
              return {
                ...task,
                steps: task.steps.map((step, index) =>
                  index === runningIndex ? { ...step, detail: message } : step,
                ),
              };
            });
          },
          onReasoning: async (update) => {
            await updateTaskProgress(input.projectId, input.ownerId, input.taskId, (task) => {
              if (!isInProgress(task)) return task;
              if (update.startNew) {
                const history = [...(task.reasoningHistory ?? [])];
                if (task.reasoning?.trim()) {
                  history.push({ label: task.reasoningLabel ?? "上一轮思考", text: task.reasoning.trim() });
                }
                return {
                  ...task,
                  reasoning: null,
                  reasoningLabel: update.label,
                  reasoningHistory: history.slice(-6),
                };
              }
              return { ...task, reasoning: update.text };
            });
          },
        });
      } catch (freeformError) {
        // 只有原本就能安全用模板的需求（如活动页/官网）才兜底；
        // 游戏、幻灯片、工具等返回错误，避免生成一个不符合需求的模板。
        if (fallbackRoute.mode !== "template" || creativeKind !== "website") throw freeformError;

        state = await loadWorkspace(input.projectId, input.ownerId);
        const currentTask = state.tasks.find((task) => task.id === input.taskId);
        if (!currentTask || !isInProgress(currentTask)) return state;

        const detail = freeformError instanceof Error ? freeformError.message : "未知错误";
        console.warn(`[atoms] 自由生成失败，改用原定模板保底：${detail.slice(0, 200)}`);
        fallbackNotice = "自由生成未成功，已自动改用活动页模板保底生成";
        generationMode = "template";
        creativeKind = "website";
        targetProjectType = inferProjectType(input.prompt);
        state = await updateTaskProgress(input.projectId, input.ownerId, input.taskId, (task) =>
          isInProgress(task)
            ? advanceTaskStep(task, 1, "自由生成未成功，改用活动页模板保底生成…")
            : task,
        );
        generated = await generateSite({
          prompt: generationPrompt,
          projectType: targetProjectType,
          onProgress: onTemplateProgress,
        });
      }
    } else {
      generated = await generateSite({
        prompt: generationPrompt,
        projectType: targetProjectType,
        onProgress: onTemplateProgress,
      });
    }

    if (fallbackNotice && generated) {
      generated = {
        ...generated,
        summary: [fallbackNotice, ...generated.summary].slice(0, 6),
        assistantMessage: `自由生成没有成功，已自动改用活动页模板保底完成。\n\n${generated.assistantMessage ?? ""}`.trim(),
      };
    }
    state = await loadWorkspace(input.projectId, input.ownerId);
    const afterGeneration = state.tasks.find((task) => task.id === input.taskId);
    if (!afterGeneration || !isInProgress(afterGeneration)) return state;

    if (generated?.reasoning) {
      state = await updateTaskProgress(input.projectId, input.ownerId, input.taskId, (task) => ({
        ...task,
        reasoning: generated?.reasoning,
      }));
    }

    state = await updateTaskProgress(input.projectId, input.ownerId, input.taskId, (task) => {
      const runningIndex = task.steps.findIndex((step) => step.status === "running");
      if (runningIndex >= 2) {
        return {
          ...task,
          steps: task.steps.map((step, index) =>
            index === runningIndex ? { ...step, detail: step.detail ?? "正在写入项目文件并检查页面渲染" } : step,
          ),
        };
      }
      return advanceTaskStep(task, 2, "正在写入项目文件并检查页面渲染");
    });
    const writingTask = state.tasks.find((task) => task.id === input.taskId);
    if (!writingTask || !isInProgress(writingTask)) return state;

    const next = generatedFreeform
      ? buildFreeformCompletedState(state, input.taskId, input, generatedFreeform, creativeKind)
      : buildCompletedState(state, input.taskId, input, generated!);
    await saveWorkspace(state, next);
    return next;
  } catch (error) {
    const message = error instanceof Error && error.message ? error.message : "生成网站失败，请稍后重试。";
    const reasoning = error instanceof ModelRequestError ? error.reasoning : undefined;
    try {
      return await markGenerationFailed(input.projectId, input.ownerId, input.taskId, message, reasoning);
    } catch {
      try {
        return await loadWorkspace(input.projectId, input.ownerId);
      } catch {
        return state;
      }
    }
  }
}

/**
 * 失败或取消的首次生成可以在同一份草稿上再试，不重复添加用户消息。
 * 返回新的任务后由调用方立即用 after() 启动后台生成。
 */
export async function retryProjectGeneration(input: {
  projectId: string;
  ownerId: string;
}): Promise<{ state: WorkspaceState; taskId: string }> {
  const state = await loadWorkspace(input.projectId, input.ownerId);
  if (state.tasks.some((task) => isInProgress(task))) {
    throw new ProjectValidationError("当前已有生成任务在执行，请稍候");
  }
  if (state.versions.length > 0 || state.files.length > 0) {
    throw new ProjectValidationError("当前项目已经有内容，请使用对话继续修改");
  }

  const resolved = await resolveProvider();
  const task = makeGenerationTask(state.project.prompt, resolved.name);
  const reused = state.tasks.find((item) => item.requirements?.length || item.problemSummary);
  const reusedTask = reused
    ? {
        ...task,
        problemSummary: reused.problemSummary,
        requirements: reused.requirements?.slice(0, 4),
        designNotes: reused.designNotes,
      }
    : task;
  const next = bumpProject(
    { ...state, tasks: [reusedTask, ...state.tasks] },
    { status: "draft" },
  );
  await saveWorkspace(state, next);
  return { state: next, taskId: reusedTask.id };
}
