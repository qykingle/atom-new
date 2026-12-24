import type { NextRequest } from "next/server";
import { getOrCreateOwner } from "@/lib/db/owner";
import { errorResponse, json, publicWorkspaceState, readJson } from "@/lib/http/api";
import { publishProject } from "@/lib/projects/publish-service";
import { publishSchema } from "@/lib/validation/schemas";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { ownerId } = await getOrCreateOwner();
    const { id } = await context.params;
    const input = publishSchema.parse(await readJson(request));
    const result = await publishProject(id, ownerId, input.versionId);
    return json({ ...result, state: publicWorkspaceState(result.state) }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
