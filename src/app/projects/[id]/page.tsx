import { Suspense } from "react";
import { ProjectWorkspace } from "@/components/workspace/ProjectWorkspace";

export default function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<WorkspaceLoading />}>
      <ResolvedProjectPage params={params} />
    </Suspense>
  );
}

async function ResolvedProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ProjectWorkspace projectId={id} />;
}

function WorkspaceLoading() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#f7f4ee] text-sm text-[#756c61]">
      正在打开项目…
    </div>
  );
}
