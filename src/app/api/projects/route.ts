import { createProjectSchema } from "@/lib/validation/schemas";
import { getOrCreateOwner } from "@/lib/db/owner";
import { generateSite } from "@/lib/ai/build-site";
import { createProject, listProjects } from "@/lib/projects/service";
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
    const generated = await generateSite({ prompt: input.prompt, provider: input.provider, projectType: input.projectType });
    const preset = {
      spec: generated.spec,
      files: generated.files,
      projectName: generated.projectName,
      summary: generated.fallbackNote ? [...generated.summary, generated.fallbackNote] : generated.summary,
      assistantMessage: generated.fallbackNote ? `${generated.assistantMessage}\n\n提示：${generated.fallbackNote}` : generated.assistantMessage,
      suggestions: generated.suggestions,
    };
    const state = await createProject({ ownerId, prompt: input.prompt, name: input.name, projectType: input.projectType, provider: generated.provider, preset });
    const publicState = publicWorkspaceState(state);
    return json({ project: publicProject(state.project), state: publicState, mockFallback: generated.fallbackUsed, providerNote: generated.fallbackNote ?? null }, 201);
  } catch (error) { return errorResponse(error); }
}
