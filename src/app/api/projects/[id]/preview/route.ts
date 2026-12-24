import type { NextRequest } from "next/server";
import { getOrCreateOwner } from "@/lib/db/owner";
import { errorResponse } from "@/lib/http/api";
import { loadWorkspace } from "@/lib/projects/service";
import { buildLivePreviewDocument, previewHeaders } from "@/lib/runtime/preview";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { ownerId } = await getOrCreateOwner();
    const { id } = await context.params;
    const state = await loadWorkspace(id, ownerId);
    return new Response(await buildLivePreviewDocument(state.files), {
      status: 200,
      headers: {
        ...previewHeaders(),
        Vary: "Cookie",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
