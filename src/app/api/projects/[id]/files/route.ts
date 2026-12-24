import type { NextRequest } from "next/server";
import { getOrCreateOwner } from "@/lib/db/owner";
import { errorResponse, json, publicWorkspaceState, readJson } from "@/lib/http/api";
import { applyFileOperation, loadWorkspace, ProjectValidationError } from "@/lib/projects/service";
import { createFileSchema, deleteFileSchema, writeFileSchema } from "@/lib/validation/schemas";
import { normalizeProjectPath } from "@/lib/validation/paths";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { ownerId } = await getOrCreateOwner();
    const { id } = await context.params;
    const state = await loadWorkspace(id, ownerId);
    const requestedPath = request.nextUrl.searchParams.get("path");
    if (requestedPath === null) return json({ files: state.files });
    const path = normalizeProjectPath(requestedPath);
    const file = state.files.find((item) => item.path === path);
    if (!file) return json({ error: "文件不存在" }, 404);
    return json({ file });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { ownerId } = await getOrCreateOwner();
    const { id } = await context.params;
    const input = createFileSchema.parse(await readJson(request));
    const result = await applyFileOperation({
      projectId: id,
      ownerId,
      path: input.path,
      content: input.content,
      operation: "create",
    });
    const file = result.state.files.find((item) => item.path === normalizeProjectPath(input.path));
    return json({ state: publicWorkspaceState(result.state), changedFiles: result.changedFiles, file }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: NextRequest, context: RouteContext) {
  try {
    const { ownerId } = await getOrCreateOwner();
    const { id } = await context.params;
    const input = writeFileSchema.parse(await readJson(request));
    const result = await applyFileOperation({
      projectId: id,
      ownerId,
      path: input.path,
      content: input.content,
      operation: "write",
    });
    return json({ state: publicWorkspaceState(result.state), changedFiles: result.changedFiles });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { ownerId } = await getOrCreateOwner();
    const { id } = await context.params;
    let body: unknown = null;
    try {
      const text = await request.text();
      if (text.trim()) body = JSON.parse(text);
    } catch {
      throw new ProjectValidationError("请求体不是有效的 JSON");
    }
    const queryPath = request.nextUrl.searchParams.get("path");
    const rawPath =
      body && typeof body === "object" && "path" in body && typeof (body as { path?: unknown }).path === "string"
        ? (body as { path: string }).path
        : queryPath;
    if (!rawPath) throw new ProjectValidationError("缺少要删除的文件路径");
    const input = deleteFileSchema.parse({ path: rawPath });
    const result = await applyFileOperation({
      projectId: id,
      ownerId,
      path: input.path,
      operation: "delete",
    });
    return json({ state: publicWorkspaceState(result.state), changedFiles: result.changedFiles });
  } catch (error) {
    return errorResponse(error);
  }
}
