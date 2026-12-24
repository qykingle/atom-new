import { after, type NextRequest } from "next/server";
import { getOrCreateOwner } from "@/lib/db/owner";
import { errorResponse, json, publicWorkspaceState } from "@/lib/http/api";
import { retryProjectGeneration, runProjectGeneration } from "@/lib/projects/generation";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(_request: NextRequest, context: RouteContext) {
  try {
    const { ownerId } = await getOrCreateOwner();
    const { id } = await context.params;
    const { state, taskId } = await retryProjectGeneration({ projectId: id, ownerId });
    const retriedTask = state.tasks.find((task) => task.id === taskId);
    // 重试复用上次已分析出的需求，直接把这一整个函数预算留给代码生成和校验；
    // 没有旧需求时才重新从分析开始。
    const hasReusedAnalysis = Boolean(retriedTask?.requirements?.length);
    after(async () => {
      await runProjectGeneration({
        projectId: state.project.id,
        ownerId,
        taskId,
        prompt: state.project.prompt,
        phase: hasReusedAnalysis ? "body" : "requirements",
      });
    });
    return json({ state: publicWorkspaceState(state), taskId }, 202);
  } catch (error) {
    return errorResponse(error);
  }
}
