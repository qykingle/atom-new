import { after } from "next/server";
import { createProjectSchema } from "@/lib/validation/schemas";
import { getOrCreateOwner } from "@/lib/db/owner";
import { listProjects } from "@/lib/projects/service";
import { createDraftProject, runProjectGeneration } from "@/lib/projects/generation";
import { errorResponse, json, publicProject, publicWorkspaceState, readJson } from "@/lib/http/api";

export async function GET() {
  try {
    const { ownerId } = await getOrCreateOwner();
    return json({ projects: await listProjects(ownerId) });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const { ownerId } = await getOrCreateOwner();
    const input = createProjectSchema.parse(await readJson(request));
    const state = await createDraftProject({ ownerId, prompt: input.prompt, name: input.name, projectType: input.projectType, creativeKind: input.creativeKind });
    const taskId = state.tasks[0]?.id;
    if (!taskId) throw new Error("missing generation task");
    after(async () => {
      await runProjectGeneration({
        projectId: state.project.id,
        ownerId,
        taskId,
        prompt: input.prompt,
        name: input.name,
        projectType: input.projectType,
      });
    });
    const publicState = publicWorkspaceState(state);
    return json({ project: publicProject(state.project), state: publicState, taskId }, 202);
  } catch (error) { return errorResponse(error); }
}
