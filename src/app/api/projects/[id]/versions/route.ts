import type { NextRequest } from "next/server";
import { getOrCreateOwner } from "@/lib/db/owner";
import { errorResponse, json, publicWorkspaceState, readJson } from "@/lib/http/api";
import { createManualVersion, loadWorkspace } from "@/lib/projects/service";
import { createVersionSchema } from "@/lib/validation/schemas";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { ownerId } = await getOrCreateOwner();
    const { id } = await context.params;
    const state = await loadWorkspace(id, ownerId);
    return json({ versions: state.versions, currentVersionId: state.project.currentVersionId });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { ownerId } = await getOrCreateOwner();
    const { id } = await context.params;
    const input = createVersionSchema.parse(await readJson(request));
    const state = await createManualVersion(id, ownerId, input.name);
    return json({ state: publicWorkspaceState(state) }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
