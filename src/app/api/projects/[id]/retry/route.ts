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
    after(async () => {
      await runProjectGeneration({
        projectId: state.project.id,
        ownerId,
        taskId,
        prompt: state.project.prompt,
      });
    });
    return json({ state: publicWorkspaceState(state), taskId }, 202);
  } catch (error) {
    return errorResponse(error);
  }
}
