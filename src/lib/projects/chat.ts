import { nanoid } from "nanoid";
import type { BuildPlan, BuildTask, SelectedElement, WorkspaceState } from "@/lib/types";
import { editSiteWithModel } from "@/lib/ai/edit-site";
import { resolveProvider } from "@/lib/ai/provider";
import {
  advanceTaskStep,
  applyPlanToWorkspace,
  cancelBuildTask,
  completeTaskWithoutChanges,
  createTaskSteps,
  loadWorkspace,
  markTaskFailed,
  saveWorkspace,
  updateTaskProgress,
} from "./service";

export interface StartTaskInput {
  content: string;
  selectedElement?: SelectedElement | null;
}

export async function queueChatTask(projectId: string, ownerId: string, input: StartTaskInput): Promise<{ state: WorkspaceState; taskId: string }> {
  const state = await loadWorkspace(projectId, ownerId);
  const resolved = await resolveProvider();
  const taskId = `task_${nanoid(10)}`;
  const task: BuildTask = {
    id: taskId,
    prompt: input.content,
    status: "analyzing",
    provider: resolved.name,
    steps: createTaskSteps(["分析修改需求", "规划文件变更", "写入项目文件", "检查并验证页面渲染"]),
    filesChanged: [],
    resultSummary: [],
    error: null,
    createdAt: new Date().toISOString(),
    completedAt: null,
  };
  const message = {
    id: `msg_${nanoid(12)}`,
    role: "user" as const,
    content: input.content,
    metadata: { taskId, provider: resolved.name, kind: "chat" as const, selectedElement: input.selectedElement ?? null },
    createdAt: task.createdAt,
  };
  const next: WorkspaceState = {
    ...state,
    messages: [...state.messages, message],
    tasks: [task, ...state.tasks],
    project: { ...state.project, revision: state.project.revision + 1, updatedAt: task.createdAt },
  };
  await saveWorkspace(state, next);
  return { state: next, taskId };
}

export async function runChatTask(projectId: string, ownerId: string, taskId: string, input: StartTaskInput): Promise<WorkspaceState> {
  try {
    const queued = await loadWorkspace(projectId, ownerId);
    const initialTask = queued.tasks.find((task) => task.id === taskId);
    if (!initialTask || initialTask.status === "cancelled") return queued;

    await updateTaskProgress(projectId, ownerId, taskId, (task) => advanceTaskStep(task, 1, "正在读取项目上下文并规划最小修改范围"));

    const current = await loadWorkspace(projectId, ownerId);
    const proposal = await editSiteWithModel({
      files: current.files,
      prompt: input.content,
      selectedElement: input.selectedElement,
      onStage: async (message, phase) => {
        await updateTaskProgress(projectId, ownerId, taskId, (task) => {
          if (task.status !== "running" && task.status !== "analyzing") return task;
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
        await updateTaskProgress(projectId, ownerId, taskId, (task) => {
          if (task.status !== "running" && task.status !== "analyzing") return task;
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

    const latest = await loadWorkspace(projectId, ownerId);
    const latestTask = latest.tasks.find((task) => task.id === taskId);
    if (!latestTask || latestTask.status === "cancelled") return latest;

    if (proposal.operations.length === 0) {
      return completeTaskWithoutChanges({
        projectId,
        ownerId,
        taskId,
        reply: proposal.reply || "模型没有返回文件修改，原项目保持不变。",
        suggestions: proposal.suggestions,
        provider: proposal.provider,
        selectedElement: input.selectedElement,
        note: proposal.summary.join("；") || "模型未返回文件修改",
      });
    }

    const plan: BuildPlan = {
      name: current.project.name,
      description: current.project.description,
      projectType: current.project.projectType,
      summary: proposal.summary.join("；"),
      operations: proposal.operations,
      assistantMessage: proposal.reply,
      suggestions: proposal.suggestions,
    };

    await updateTaskProgress(projectId, ownerId, taskId, (task) => {
      const runningIndex = task.steps.findIndex((step) => step.status === "running");
      if (runningIndex >= 3) return task;
      if (runningIndex === 2) {
        return {
          ...task,
          steps: task.steps.map((step, index) =>
            index === 2 ? { ...step, detail: "正在应用文件变更并保留旧版本" } : step,
          ),
        };
      }
      return advanceTaskStep(task, 2, "正在应用文件变更并保留旧版本");
    });

    const beforeApply = await loadWorkspace(projectId, ownerId);
    const taskBeforeApply = beforeApply.tasks.find((task) => task.id === taskId);
    if (!taskBeforeApply || taskBeforeApply.status === "cancelled") return beforeApply;

    const result = await applyPlanToWorkspace({
      projectId,
      ownerId,
      taskId,
      prompt: input.content,
      plan,
      summary: proposal.summary,
      reply: proposal.reply,
      suggestions: proposal.suggestions,
      provider: proposal.provider,
      selectedElement: input.selectedElement,
      verification: proposal.verification,
    });
    return result.state;
  } catch (error) {
    const message = error instanceof Error && error.message ? error.message : "修改流程未能完成，已保留原项目";
    try {
      return await markTaskFailed({ projectId, ownerId, taskId, message });
    } catch {
      return loadWorkspace(projectId, ownerId);
    }
  }
}

export { cancelBuildTask };
