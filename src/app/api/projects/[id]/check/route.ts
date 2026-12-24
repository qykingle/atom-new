import type { NextRequest } from "next/server";
import { getOrCreateOwner } from "@/lib/db/owner";
import { errorResponse, json } from "@/lib/http/api";
import { runStaticChecks } from "@/lib/projects/runtime-check";
import { loadWorkspace } from "@/lib/projects/service";
import { assertReactPreviewRenders } from "@/lib/runtime/react-render-check";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { ownerId } = await getOrCreateOwner();
    const { id } = await context.params;
    const state = await loadWorkspace(id, ownerId);
    const staticCheck = runStaticChecks(state.files);
    if (!staticCheck.ok) return json(staticCheck);
    try {
      await assertReactPreviewRenders(state.files);
      return json(staticCheck);
    } catch (error) {
      return json({
        ...staticCheck,
        ok: false,
        errors: [`预览渲染检查：${error instanceof Error ? error.message : "页面无法渲染"}`],
      });
    }
  } catch (error) {
    return errorResponse(error);
  }
}
