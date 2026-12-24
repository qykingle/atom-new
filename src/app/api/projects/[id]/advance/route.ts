import { after } from "next/server";
import { getOrCreateOwner } from "@/lib/db/owner";
import { errorResponse, json, publicWorkspaceState } from "@/lib/http/api";
import { loadWorkspace, updateTaskProgress } from "@/lib/projects/service";
import { runProjectGeneration } from "@/lib/projects/generation";
import { isTaskActive } from "@/lib/client/workspace";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * 客户端看到某条任务已进入 awaitingStage="generate" 时，调用这个接口。
 * 它清掉等待标记并立即返回，通过 after() 在另一次 Vercel 函数调用里继续生成。
 */
export async function POST(_request: Request, context: RouteContext) {
  try {
    const { ownerId } = await getOrCreateOwner();
    const { id } = await context.params;
    const state = await loadWorkspace(id, ownerId);
    const waiting = state.tasks.find(
      (task) => task.awaitingStage === "generate" && isTaskActive(task.status),
    );
    if (!waiting) {
      return json({ state: publicWorkspaceState(state), started: false }, 202);
    }

    const claimed = await updateTaskProgress(id, ownerId, waiting.id, (task) =>
      isTaskActive(task.status) ? { ...task, awaitingStage: null } : task,
    );
    after(async () => {
      await runProjectGeneration({
        projectId: id,
        ownerId,
        taskId: waiting.id,
        prompt: waiting.prompt,
        phase: "body",
      });
    });
    return json(
      { state: publicWorkspaceState(claimed), taskId: waiting.id, started: true },
      202,
    );
  } catch (error) {
    return errorResponse(error);
  }
}
