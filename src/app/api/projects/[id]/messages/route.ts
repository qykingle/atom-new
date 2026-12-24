import { after, type NextRequest } from "next/server";
import { getOrCreateOwner } from "@/lib/db/owner";
import { queueChatTask, runChatTask } from "@/lib/projects/chat";
import { sendMessageSchema } from "@/lib/validation/schemas";
import { errorResponse, json, publicWorkspaceState, readJson } from "@/lib/http/api";

interface RouteContext { params: Promise<{ id: string }>; }

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { ownerId } = await getOrCreateOwner();
    const { id } = await context.params;
    const input = sendMessageSchema.parse(await readJson(request));
    const queued = await queueChatTask(id, ownerId, input);
    after(async () => {
      await runChatTask(id, ownerId, queued.taskId, input);
    });
    const task = queued.state.tasks.find((item) => item.id === queued.taskId);
    return json({ state: publicWorkspaceState(queued.state), task, taskId: queued.taskId }, 202);
  } catch (error) { return errorResponse(error); }
}
