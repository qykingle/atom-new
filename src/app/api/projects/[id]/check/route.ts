import type { NextRequest } from "next/server";
import { getOrCreateOwner } from "@/lib/db/owner";
import { errorResponse, json } from "@/lib/http/api";
import { runStaticChecks } from "@/lib/projects/runtime-check";
import { loadWorkspace } from "@/lib/projects/service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { ownerId } = await getOrCreateOwner();
    const { id } = await context.params;
    const state = await loadWorkspace(id, ownerId);
    return json(runStaticChecks(state.files));
  } catch (error) {
    return errorResponse(error);
  }
}
