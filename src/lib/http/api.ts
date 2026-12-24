import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { ModelNotConfiguredError, ModelRequestError } from "@/lib/ai/provider";
import { ModelSettingsValidationError } from "@/lib/ai/model-settings";
import { StorageConfigurationError, StoreConflictError } from "@/lib/db";
import { ProjectNotFoundError, ProjectValidationError } from "@/lib/projects/service";
import { PublishConfigurationError, PublishProviderError } from "@/lib/publish/vercel";
import type { PublicWorkspaceState, WorkspaceState } from "@/lib/types";
import { PathValidationError } from "@/lib/validation/paths";

export function json<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

/** 序列化公开工作区，显式剔除只供访客隔离和存储使用的 ownerId。 */
export function publicWorkspaceState(state: WorkspaceState): PublicWorkspaceState {
  const { ownerId: _ownerId, ...project } = state.project;
  void _ownerId;
  return { ...state, project };
}

export function publicProject(project: WorkspaceState["project"]) {
  const { ownerId: _ownerId, ...visible } = project;
  void _ownerId;
  return visible;
}

export function errorResponse(error: unknown): NextResponse {
  if (error instanceof ZodError) {
    return json({ error: "输入内容不符合要求", details: error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })) }, 400);
  }
  if (error instanceof ProjectNotFoundError) return json({ error: error.message }, 404);
  if (error instanceof ProjectValidationError || error instanceof PathValidationError) return json({ error: error.message }, 400);
  if (error instanceof StoreConflictError) return json({ error: error.message, retryable: true }, 409);
  if (error instanceof StorageConfigurationError) return json({ error: error.message }, 503);
  if (error instanceof ModelNotConfiguredError) return json({ error: error.message, code: "MODEL_NOT_CONFIGURED" }, 400);
  if (error instanceof ModelRequestError) return json({ error: error.message, code: "MODEL_REQUEST_FAILED" }, 502);
  if (error instanceof ModelSettingsValidationError) return json({ error: error.message }, 400);
  if (error instanceof PublishConfigurationError) return json({ error: error.message, code: "PUBLISH_NOT_CONFIGURED" }, 503);
  if (error instanceof PublishProviderError) return json({ error: error.message, code: "PUBLISH_PROVIDER_ERROR" }, 502);
  console.error("[atoms-api] unexpected error:", error instanceof Error ? error.name : "unknown");
  return json({ error: "服务暂时不可用，请稍后重试" }, 500);
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ProjectValidationError("请求体不是有效的 JSON");
  }
}
