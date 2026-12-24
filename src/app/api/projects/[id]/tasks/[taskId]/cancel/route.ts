import type { NextRequest } from "next/server";
import { getOrCreateOwner } from "@/lib/db/owner";
import { cancelBuildTask } from "@/lib/projects/chat";
import { errorResponse, json, publicWorkspaceState } from "@/lib/http/api";

interface RouteContext { params: Promise<{ id: string; taskId: string }>; }

export async function POST(_request: NextRequest, context: RouteContext) {
  try {
    const { ownerId } = await getOrCreateOwner();
    const { id, taskId } = await context.params;
    const state = await cancelBuildTask(id, ownerId, taskId);
    return json({ state: publicWorkspaceState(state) });
  } catch (error) { return errorResponse(error); }
}
