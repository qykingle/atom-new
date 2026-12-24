import type { NextRequest } from "next/server";
import { getOrCreateOwner } from "@/lib/db/owner";
import { deleteProject, loadWorkspace, renameProject } from "@/lib/projects/service";
import { updateProjectSchema } from "@/lib/validation/schemas";
import { errorResponse, json, publicWorkspaceState, readJson } from "@/lib/http/api";

interface RouteContext { params: Promise<{ id: string }>; }

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { ownerId } = await getOrCreateOwner();
    const { id } = await context.params;
    return json({ state: publicWorkspaceState(await loadWorkspace(id, ownerId)) });
  } catch (error) { return errorResponse(error); }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const { ownerId } = await getOrCreateOwner();
    const { id } = await context.params;
    const patch = updateProjectSchema.parse(await readJson(request));
    return json({ state: publicWorkspaceState(await renameProject(id, ownerId, patch)) });
  } catch (error) { return errorResponse(error); }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const { ownerId } = await getOrCreateOwner();
    const { id } = await context.params;
    await loadWorkspace(id, ownerId);
    await deleteProject(id, ownerId);
    return json({ ok: true });
  } catch (error) { return errorResponse(error); }
}
