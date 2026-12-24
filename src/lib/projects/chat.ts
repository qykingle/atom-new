import { nanoid } from "nanoid";
import type { BuildPlan, BuildTask, SelectedElement, WorkspaceState } from "@/lib/types";
import { editSiteWithModel } from "@/lib/ai/edit-site";
import { resolveProvider, type ProviderChoice } from "@/lib/ai/provider";
import {
  advanceTaskStep,
  applyPlanToWorkspace,
  cancelBuildTask,
  completeTaskWithoutChanges,
  createTaskSteps,
  deterministicEditPlan,
  loadWorkspace,
  markTaskFailed,
  saveWorkspace,
  updateTaskProgress,
} from "./service";

export interface StartTaskInput {
  content: string;
  provider?: ProviderChoice;
  selectedElement?: SelectedElement | null;
}

export async function queueChatTask(projectId: string, ownerId: string, input: StartTaskInput): Promise<{ state: WorkspaceState; taskId: string }> {
  const state = await loadWorkspace(projectId, ownerId);
  const taskId = `task_${nanoid(10)}`;
  const resolved = resolveProvider(input.provider);
  const task: BuildTask = {
    id: taskId,
    prompt: input.content,
    status: "analyzing",
    provider: resolved.name,
    steps: createTaskSteps(["分析修改需求", "规划文件变更", "写入项目文件", "运行静态检查"]),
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
      provider: input.provider,
      selectedElement: input.selectedElement,
    });

    let plan: BuildPlan;
    let summary: string[];
    let reply: string;
    let suggestions: string[];
    let provider = proposal.provider;
    let note = proposal.fallbackNote;

    if (proposal.operations.length > 0) {
      plan = {
        name: current.project.name,
        description: current.project.description,
        projectType: current.project.projectType,
        summary: proposal.summary.join("；"),
        operations: proposal.operations,
        assistantMessage: proposal.reply,
        suggestions: proposal.suggestions,
      };
      summary = proposal.summary;
      reply = proposal.reply;
      suggestions = proposal.suggestions;
    } else {
      const fallback = deterministicEditPlan(current, input.content, input.selectedElement);
      plan = fallback.plan;
      summary = fallback.summary;
      reply = fallback.reply;
      suggestions = fallback.suggestions;
      provider = "mock";
      if (proposal.usedFallback) {
        note = proposal.fallbackNote;
        summary = [...summary, "真实模型未产出可用修改，已由确定性引擎处理"];
      }
    }

    const latest = await loadWorkspace(projectId, ownerId);
    const latestTask = latest.tasks.find((task) => task.id === taskId);
    if (!latestTask || latestTask.status === "cancelled") return latest;

    if (plan.operations.length === 0) {
      return completeTaskWithoutChanges({
        projectId,
        ownerId,
        taskId,
        reply,
        suggestions,
        provider,
        selectedElement: input.selectedElement,
        note,
      });
    }

    await updateTaskProgress(projectId, ownerId, taskId, (task) => advanceTaskStep(task, 2, "正在应用文件变更并保留旧版本"));

    const beforeApply = await loadWorkspace(projectId, ownerId);
    const taskBeforeApply = beforeApply.tasks.find((task) => task.id === taskId);
    if (!taskBeforeApply || taskBeforeApply.status === "cancelled") return beforeApply;

    const finalReply = note ? `${reply}\n\n提示：${note}` : reply;
    const result = await applyPlanToWorkspace({
      projectId,
      ownerId,
      taskId,
      prompt: input.content,
      plan,
      summary,
      reply: finalReply,
      suggestions,
      provider,
      selectedElement: input.selectedElement,
    });
    return result.state;
  } catch (error) {
    const message = error instanceof Error && error.message.includes("另一个请求") ? error.message : "修改流程未能完成，已保留原项目";
    try {
      return await markTaskFailed({ projectId, ownerId, taskId, message });
    } catch {
      return loadWorkspace(projectId, ownerId);
    }
  }
}

export { cancelBuildTask };
