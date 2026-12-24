import type { Deployment, ProjectFile, WorkspaceState } from "@/lib/types";
import { createVercelDeployment, fetchVercelDeployment, getVercelConfig } from "@/lib/publish/vercel";
import { runStaticChecks } from "./runtime-check";
import { createSnapshotBeforePublish, loadWorkspace, ProjectValidationError, saveWorkspace, updateDeployment } from "./service";

export async function publishProject(projectId: string, ownerId: string, versionId?: string): Promise<{ state: WorkspaceState; deployment: Deployment }> {
  getVercelConfig();
  const current = await loadWorkspace(projectId, ownerId);
  let publishFiles: ProjectFile[] = current.files;
  let snapshotName = "发布前快照";
  let snapshotSummary = "发布前自动保存的版本";

  if (versionId) {
    const target = current.versions.find((version) => version.id === versionId);
    if (!target) throw new ProjectValidationError("待发布的版本不存在");
    const check = runStaticChecks(target.files);
    if (!target.isRunnable || !check.ok) throw new ProjectValidationError("该版本未通过运行检查，不能发布");
    const publishedAt = new Date().toISOString();
    publishFiles = target.files.map((file) => ({ ...file, source: "system" as const, updatedAt: publishedAt }));
    snapshotName = `发布快照 · 版本 #${target.number}`;
    snapshotSummary = `发布「${target.name}」前自动保存的版本`;
  }

  const snapshotState = await createSnapshotBeforePublish(projectId, ownerId, {
    files: publishFiles,
    name: snapshotName,
    summary: snapshotSummary,
  });
  const deploymentState = versionId ? { ...snapshotState, files: publishFiles } : snapshotState;
  const deployment = await createVercelDeployment(deploymentState);
  const fresh = await loadWorkspace(projectId, ownerId);
  const next = updateDeployment(fresh, deployment);
  await saveWorkspace(fresh, next);
  return { state: next, deployment };
}

export async function refreshProjectDeployment(projectId: string, ownerId: string, deploymentId?: string): Promise<WorkspaceState> {
  const state = await loadWorkspace(projectId, ownerId);
  if (deploymentId && !state.deployments.some((item) => item.id === deploymentId)) {
    throw new ProjectValidationError("部署记录不存在");
  }
  const targets = deploymentId
    ? state.deployments.filter((item) => item.id === deploymentId)
    : state.deployments.filter((item) => item.status === "queued" || item.status === "building").slice(0, 3);
  if (targets.length === 0) return state;

  let latest = state;
  for (const target of targets) {
    if (!target.externalId) continue;
    const remote = await fetchVercelDeployment(target.externalId);
    const current = await loadWorkspace(projectId, ownerId);
    const updated: Deployment = { ...target, ...remote };
    const next = updateDeployment(current, updated);
    await saveWorkspace(current, next);
    latest = next;
  }
  return latest;
}
