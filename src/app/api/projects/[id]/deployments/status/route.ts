import type { NextRequest } from "next/server";
import { getOrCreateOwner } from "@/lib/db/owner";
import { errorResponse, json, publicWorkspaceState, readJson } from "@/lib/http/api";
import { refreshProjectDeployment } from "@/lib/projects/publish-service";
import { deploymentStatusSchema } from "@/lib/validation/schemas";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { ownerId } = await getOrCreateOwner();
    const { id } = await context.params;
    const deploymentId = request.nextUrl.searchParams.get("deploymentId")?.trim() || undefined;
    const state = await refreshProjectDeployment(id, ownerId, deploymentId);
    return json({ state: publicWorkspaceState(state) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { ownerId } = await getOrCreateOwner();
    const { id } = await context.params;
    const input = deploymentStatusSchema.parse(await readJson(request));
    const state = await refreshProjectDeployment(id, ownerId, input.deploymentId);
    return json({ state: publicWorkspaceState(state) });
  } catch (error) {
    return errorResponse(error);
  }
}
