import type { NextRequest } from "next/server";
import { getOrCreateOwner } from "@/lib/db/owner";
import { errorResponse, json, publicWorkspaceState, readJson } from "@/lib/http/api";
import { applyFileOperation } from "@/lib/projects/service";
import { renameFileSchema } from "@/lib/validation/schemas";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const { ownerId } = await getOrCreateOwner();
    const { id } = await context.params;
    const input = renameFileSchema.parse(await readJson(request));
    const result = await applyFileOperation({
      projectId: id,
      ownerId,
      path: input.from,
      toPath: input.to,
      operation: "rename",
    });
    return json({ state: publicWorkspaceState(result.state), changedFiles: result.changedFiles });
  } catch (error) {
    return errorResponse(error);
  }
}
