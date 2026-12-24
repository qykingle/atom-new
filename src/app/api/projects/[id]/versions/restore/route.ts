import type { NextRequest } from "next/server";
import { getOrCreateOwner } from "@/lib/db/owner";
import { errorResponse, json, publicWorkspaceState, readJson } from "@/lib/http/api";
import { restoreVersion } from "@/lib/projects/service";
import { restoreVersionSchema } from "@/lib/validation/schemas";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { ownerId } = await getOrCreateOwner();
    const { id } = await context.params;
    const input = restoreVersionSchema.parse(await readJson(request));
    const state = await restoreVersion(id, ownerId, input.versionId);
    return json({ state: publicWorkspaceState(state) });
  } catch (error) {
    return errorResponse(error);
  }
}
