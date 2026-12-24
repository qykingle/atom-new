import type { NextRequest } from "next/server";
import { getOrCreateOwner } from "@/lib/db/owner";
import { errorResponse } from "@/lib/http/api";
import { buildProjectZip } from "@/lib/projects/export-zip";
import { loadWorkspace } from "@/lib/projects/service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function exportFileName(projectName: string, id: string): string {
  const stem = projectName
    .replace(/[\\/:*?"<>|\r\n]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 48) || `atoms-${id}`;
  return `${stem}.zip`;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { ownerId } = await getOrCreateOwner();
    const { id } = await context.params;
    const state = await loadWorkspace(id, ownerId);
    const archive = buildProjectZip(state.files);
    const name = exportFileName(state.project.name, id);
    const asciiName = `atoms-${id}.zip`;

    return new Response(archive, {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(name)}`,
        "Content-Length": String(archive.byteLength),
        "Cache-Control": "no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
