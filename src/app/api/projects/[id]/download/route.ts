import type { NextRequest } from "next/server";
import { getOrCreateOwner } from "@/lib/db/owner";
import { errorResponse } from "@/lib/http/api";
import { loadWorkspace } from "@/lib/projects/service";
import { buildLivePreviewDocument } from "@/lib/runtime/preview";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { ownerId } = await getOrCreateOwner();
    const { id } = await context.params;
    const state = await loadWorkspace(id, ownerId);
    const format = request.nextUrl.searchParams.get("format");

    if (format === "html") {
      return new Response(await buildLivePreviewDocument(state.files), {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Disposition": `attachment; filename="atoms-${id}.html"`,
          "Cache-Control": "no-store, max-age=0",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    const exported = {
      format: "atoms-project-export",
      formatVersion: 1,
      exportedAt: new Date().toISOString(),
      project: {
        id: state.project.id,
        name: state.project.name,
        description: state.project.description,
        prompt: state.project.prompt,
        projectType: state.project.projectType,
        status: state.project.status,
        framework: state.project.framework,
        currentVersionId: state.project.currentVersionId,
        createdAt: state.project.createdAt,
        updatedAt: state.project.updatedAt,
        publishedUrl: state.project.publishedUrl,
      },
      files: state.files.map((file) => ({
        path: file.path,
        content: file.content,
        language: file.language,
        source: file.source,
        updatedAt: file.updatedAt,
      })),
      versions: state.versions.map((version) => ({
        id: version.id,
        number: version.number,
        name: version.name,
        summary: version.summary,
        source: version.source,
        changedFiles: version.changedFiles,
        isRunnable: version.isRunnable,
        fileCount: version.files.length,
        createdAt: version.createdAt,
      })),
      deployments: state.deployments,
    };

    return new Response(JSON.stringify(exported, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="atoms-${id}.json"`,
        "Cache-Control": "no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
