"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  Cloud,
  ExternalLink,
  Globe2,
  KeyRound,
  Loader2,
  RefreshCw,
  Rocket,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import type { Deployment, WorkspaceState } from "@/lib/types";
import type { SystemStatus } from "@/lib/client/workspace";
import { isTaskActive } from "@/lib/client/workspace";
import { ApiRequestError, apiRequest, formatDateTime, formatRelativeTime } from "@/lib/client/api";
import { Select } from "@/components/ui/select";

interface PublishPanelProps {
  projectId: string;
  state: WorkspaceState;
  status: SystemStatus | null;
  onStateChange: (next: WorkspaceState) => void;
  onError: (message: string) => void;
  onSaved: (message: string) => void;
}

const DEPLOYMENT_LABELS: Record<Deployment["status"], string> = {
  queued: "排队中",
  building: "构建中",
  ready: "已上线",
  error: "部署失败",
};

const DEPLOYMENT_STYLES: Record<Deployment["status"], string> = {
  queued: "border-[#e3c9aa] bg-[#fcf3e8] text-[#8a532a]",
  building: "border-[#e3c9aa] bg-[#fcf3e8] text-[#8a532a]",
  ready: "border-[#c7ddcf] bg-[#f2f9f5] text-[#347157]",
  error: "border-[#e7bdb5] bg-[#fff3f0] text-[#a33c30]",
};

const CURRENT_VERSION_VALUE = "__current_workspace__";

function absoluteUrl(value: string | null): string | null {
  if (!value) return null;
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}

export function PublishPanel({
  projectId,
  state,
  status,
  onStateChange,
  onError,
  onSaved,
}: PublishPanelProps) {
  const [versionId, setVersionId] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const configured = Boolean(status?.publish.configured);
  const activeDeployments = useMemo(
    () => state.deployments.filter((item) => item.status === "queued" || item.status === "building"),
    [state.deployments],
  );
  const activeKey = activeDeployments.map((item) => item.id).join(",");
  const versions = useMemo(
    () => [...state.versions].sort((a, b) => b.number - a.number),
    [state.versions],
  );
  const versionOptions = useMemo(
    () => [
      { value: CURRENT_VERSION_VALUE, label: `当前工作区文件（${state.files.length} 个文件）` },
      ...versions.map((version) => ({
        value: version.id,
        label: `#${version.number} · ${version.name}${version.isRunnable ? "" : "（不可运行）"}`,
        disabled: !version.isRunnable,
      })),
    ],
    [state.files.length, versions],
  );
  const publishedUrl = absoluteUrl(state.project.publishedUrl);
  const taskRunning = state.tasks.some((task) => isTaskActive(task.status));

  useEffect(() => {
    if (!activeKey) return;
    let cancelled = false;
    const timer = setInterval(async () => {
      try {
        const payload = await apiRequest<{ state: WorkspaceState }>(`/api/projects/${projectId}/deployments/status`, {
          method: "POST",
          body: {},
        });
        if (!cancelled) onStateChange(payload.state);
      } catch {
        // 轮询失败不打扰用户，可点击「刷新状态」手动重试。
      }
    }, 5000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [projectId, activeKey, onStateChange]);

  async function publish() {
    if (publishing || taskRunning) return;
    if (!configured) {
      setError("尚未配置 VERCEL_TOKEN，请先在服务端环境变量中完成发布配置。");
      return;
    }
    setPublishing(true);
    setError(null);
    try {
      const payload = await apiRequest<{ state: WorkspaceState; deployment: Deployment }>(`/api/projects/${projectId}/publish`, {
        method: "POST",
        body: versionId ? { versionId } : {},
      });
      onStateChange(payload.state);
      onSaved(
        payload.deployment.status === "ready"
          ? "Vercel 部署已完成"
          : "已提交到 Vercel，正在构建部署，可在下方查看状态",
      );
    } catch (publishError) {
      const message = publishError instanceof ApiRequestError ? publishError.message : "发布失败，请稍后重试";
      setError(message);
      onError(message);
    } finally {
      setPublishing(false);
    }
  }

  async function refreshDeployment(deploymentId?: string) {
    if (refreshingId) return;
    setRefreshingId(deploymentId ?? "__all__");
    try {
      const payload = await apiRequest<{ state: WorkspaceState }>(`/api/projects/${projectId}/deployments/status`, {
        method: "POST",
        body: deploymentId ? { deploymentId } : {},
      });
      onStateChange(payload.state);
      if (!deploymentId) onSaved("已刷新部署状态");
    } catch (refreshError) {
      onError(refreshError instanceof ApiRequestError ? refreshError.message : "刷新部署状态失败");
    } finally {
      setRefreshingId(null);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#fbf9f5]">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#e2d8ca] bg-[#fffdf9] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#2a251f] text-[#f9f2e8]">
            <Rocket className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-[#322b24]">发布到 Vercel</p>
            <p className="truncate text-[10px] text-[#93897b]">把项目静态文件通过 Vercel Deployments API 发布为可访问网站</p>
          </div>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-medium ${
            configured
              ? "border-[#c7ddcf] bg-[#f2f9f5] text-[#347157]"
              : "border-[#e3c9aa] bg-[#fcf3e8] text-[#8a532a]"
          }`}
        >
          {configured ? <ShieldCheck className="h-3 w-3" /> : <KeyRound className="h-3 w-3" />}
          {configured ? `Vercel 已配置 · ${status?.publish.target === "preview" ? "Preview" : "Production"}` : "Vercel 未配置"}
        </span>
      </div>

      <div className="atoms-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto p-3 sm:p-4">
        {!configured ? (
          <div className="rounded-xl border border-[#e4c9ab] bg-[#fcf4e9] p-4">
            <div className="flex items-start gap-2.5">
              <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-[#925b2d]" />
              <div className="min-w-0">
                <h2 className="text-xs font-semibold text-[#6e4424]">发布前需要在服务端配置 Vercel 凭证</h2>
                <p className="mt-1 text-[11px] leading-5 text-[#856747]">
                  凭证只在服务端读取，不会发送到浏览器。工作台的实时预览不依赖该凭证；配置后即可把当前项目部署到你的 Vercel 账户。
                </p>
                <details className="mt-2 text-[11px] text-[#7f6243]">
                  <summary className="cursor-pointer font-medium text-[#7a4b25]">查看所需环境变量</summary>
                  <pre className="atoms-scrollbar mt-2 overflow-x-auto rounded-lg border border-[#e7d4bd] bg-[#fffaf3] p-3 font-mono text-[10px] leading-5 text-[#594532]">
{`VERCEL_TOKEN=你的 Vercel 访问令牌
VERCEL_TEAM_ID=可选，团队 ID
VERCEL_PROJECT_NAME=可选，固定项目名；留空则按项目自动生成
VERCEL_DEPLOY_TARGET=可选，production 或 preview`}
                  </pre>
                </details>
              </div>
            </div>
          </div>
        ) : null}

        <div className="grid gap-3 lg:grid-cols-2">
          <div className="rounded-xl border border-[#e1d8cb] bg-[#fffdf9] p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-xs font-semibold text-[#3a3128]">
                <Globe2 className="h-4 w-4 text-[#8a5a34]" />
                正式发布地址
              </h2>
              {publishedUrl ? (
                <a
                  href={publishedUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8b4e27] hover:underline"
                >
                  访问网站
                  <ExternalLink className="h-3 w-3" />
                </a>
              ) : null}
            </div>
            {publishedUrl ? (
              <>
                <p className="mt-2 break-all font-mono text-[11px] text-[#4c4238]">{publishedUrl}</p>
                <p className="mt-1.5 text-[10px] text-[#948a7d]">
                  最近发布：{state.project.publishedAt ? formatDateTime(state.project.publishedAt) : "未知"}
                </p>
              </>
            ) : (
              <p className="mt-2 text-[11px] leading-5 text-[#877d70]">这个项目还没有发布记录。首次发布成功后，这里会显示 Vercel 返回的正式访问地址。</p>
            )}
          </div>

          <div className="rounded-xl border border-[#e1d8cb] bg-[#fffdf9] p-4">
            <h2 className="flex items-center gap-2 text-xs font-semibold text-[#3a3128]">
              <Cloud className="h-4 w-4 text-[#6d7f91]" />
              工作台预览与发布边界
            </h2>
            <p className="mt-2 text-[11px] leading-5 text-[#7c7265]">
              工作台内的 iframe 实时预览属于草稿预览；「发布」会把通过静态检查的 HTML/CSS/JS 文件快照上传到 Vercel，生成独立的正式地址。
            </p>
            <p className="mt-2 rounded-lg bg-[#f7f2ea] px-2.5 py-1.5 text-[10px] leading-4 text-[#897a68]">
              每次发布前会自动创建一个「发布前快照」版本；若选择历史版本发布，会直接发布该版本的文件，不覆盖当前工作区。
            </p>
          </div>
        </div>

        <section className="rounded-xl border border-[#e1d8cb] bg-[#fffdf9] p-4">
          <h2 className="text-xs font-semibold text-[#3a3128]">发起一次新发布</h2>
          <div className="mt-3 flex flex-wrap items-end gap-2.5">
            <div className="min-w-[220px] flex-1">
              <span className="mb-1.5 block text-[10px] font-medium text-[#7f7568]">选择要发布的版本</span>
              <Select
                value={versionId || CURRENT_VERSION_VALUE}
                onValueChange={(value) => setVersionId(value === CURRENT_VERSION_VALUE ? "" : value)}
                options={versionOptions}
                ariaLabel="选择要发布的版本"
                disabled={publishing || !configured}
                className="h-9 w-full border border-[#ddd2c3] bg-white px-2.5 text-xs text-[#3d342c] hover:border-[#c7b49d] disabled:bg-[#f3efe9]"
                contentClassName="w-[min(420px,var(--radix-select-content-available-width))]"
              />
            </div>
            <button
              type="button"
              onClick={() => void publish()}
              disabled={!configured || publishing || taskRunning}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#8e502a] px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-[#753f20] disabled:bg-[#cfc5b8]"
            >
              {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />}
              {publishing ? "正在提交到 Vercel…" : publishedUrl ? "重新发布" : "发布到 Vercel"}
            </button>
          </div>
          {taskRunning ? (
            <p className="mt-2 flex items-center gap-1.5 text-[11px] text-[#8a532a]">
              <TriangleAlert className="h-3.5 w-3.5" />
              AI 任务正在修改项目，完成后才能发布。
            </p>
          ) : null}
          {error ? (
            <p className="mt-2.5 flex items-start gap-2 rounded-lg border border-[#ecc5bd] bg-[#fff4f1] px-3 py-2 text-xs leading-5 text-[#9c3d30]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {error}
            </p>
          ) : null}
        </section>

        <section className="rounded-xl border border-[#e1d8cb] bg-[#fffdf9]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eee7dc] px-4 py-3">
            <h2 className="flex items-center gap-2 text-xs font-semibold text-[#3a3128]">
              <Clock3 className="h-4 w-4 text-[#7d7062]" />
              部署记录
              <span className="rounded-full bg-[#f3eee7] px-1.5 py-0.5 text-[10px] text-[#81766a]">{state.deployments.length}</span>
            </h2>
            {state.deployments.length > 0 ? (
              <button
                type="button"
                onClick={() => void refreshDeployment()}
                disabled={Boolean(refreshingId)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#e0d6c8] bg-white px-2.5 text-[11px] font-medium text-[#655b4f] transition hover:border-[#c5ab8f] hover:text-[#824b26] disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshingId === "__all__" ? "animate-spin" : ""}`} />
                刷新状态
              </button>
            ) : null}
          </div>
          <div className="space-y-2.5 p-3.5">
            {state.deployments.length === 0 ? (
              <p className="text-xs leading-5 text-[#877d71]">
                还没有部署记录。配置 Vercel 凭证后点击「发布到 Vercel」，这里会显示排队、构建、上线或失败状态。
              </p>
            ) : (
              [...state.deployments].reverse().map((deployment) => {
                const url = absoluteUrl(deployment.url);
                const active = deployment.status === "queued" || deployment.status === "building";
                return (
                  <div key={deployment.id} className="rounded-xl border border-[#e8e0d5] bg-[#fdfbf7] p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        {deployment.status === "ready" ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#3d7b5c]" />
                        ) : deployment.status === "error" ? (
                          <AlertCircle className="h-4 w-4 shrink-0 text-[#b24638]" />
                        ) : (
                          <Loader2 className={`h-4 w-4 shrink-0 text-[#9b5b2f] ${active ? "animate-spin" : ""}`} />
                        )}
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${DEPLOYMENT_STYLES[deployment.status]}`}>
                          {DEPLOYMENT_LABELS[deployment.status]}
                        </span>
                        <span className="truncate font-mono text-[10px] text-[#93897b]">#{deployment.id.slice(-10)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {url ? (
                          <a
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8b4e27] hover:underline"
                          >
                            打开部署地址
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => void refreshDeployment(deployment.id)}
                          disabled={Boolean(refreshingId)}
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#e0d6c8] bg-white px-2 text-[10px] text-[#6d6256] hover:border-[#c5ab8f] disabled:opacity-60"
                        >
                          <RefreshCw className={`h-3 w-3 ${refreshingId === deployment.id ? "animate-spin" : ""}`} />
                          刷新
                        </button>
                      </div>
                    </div>
                    {url ? <p className="mt-2 break-all font-mono text-[11px] text-[#4c4238]">{url}</p> : null}
                    {deployment.error ? (
                      <p className="mt-2 rounded-lg border border-[#ecc5bd] bg-[#fff4f1] px-2.5 py-1.5 text-[11px] leading-5 text-[#9c3d30]">
                        {deployment.error}
                      </p>
                    ) : null}
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] text-[#948a7d]">
                      <span>创建于 {formatRelativeTime(deployment.createdAt)}</span>
                      <span>·</span>
                      <span>更新于 {formatDateTime(deployment.updatedAt)}</span>
                      {deployment.externalId ? <span>· Vercel ID：{deployment.externalId}</span> : null}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
