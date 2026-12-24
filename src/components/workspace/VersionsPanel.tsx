"use client";

import { useMemo, useState } from "react";
import { diffLines } from "diff";
import {
  AlertCircle,
  ArrowRightLeft,
  Check,
  Clock3,
  FileDiff,
  GitBranch,
  History,
  Loader2,
  RotateCcw,
  Save,
  ShieldAlert,
} from "lucide-react";
import type { Version, WorkspaceState } from "@/lib/types";
import { ApiRequestError, apiRequest, formatDateTime, formatRelativeTime } from "@/lib/client/api";
import type { SaveState } from "@/lib/client/workspace";
import { useConfirmDialog } from "@/components/ui/confirm-dialog";

interface VersionsPanelProps {
  projectId: string;
  state: WorkspaceState;
  busy?: boolean;
  onStateChange: (next: WorkspaceState) => void;
  onSaveStateChange?: (state: SaveState) => void;
  onError: (message: string) => void;
  onSaved: (message: string) => void;
}

const SOURCE_LABELS: Record<Version["source"], { label: string; className: string }> = {
  ai: { label: "AI 修改", className: "border-[#d9c6e2] bg-[#f7f0fb] text-[#6d4a83]" },
  user: { label: "手动保存", className: "border-[#c9ddcf] bg-[#f0f8f3] text-[#39715a]" },
  publish: { label: "发布快照", className: "border-[#c6d6e8] bg-[#eff5fb] text-[#3c6088]" },
  rollback: { label: "回滚记录", className: "border-[#e7d3b8] bg-[#fbf3e7] text-[#875626]" },
};

export function VersionsPanel({
  projectId,
  state,
  busy = false,
  onStateChange,
  onSaveStateChange,
  onError,
  onSaved,
}: VersionsPanelProps) {
  const [selectedId, setSelectedId] = useState<string | null>(state.project.currentVersionId ?? state.versions[state.versions.length - 1]?.id ?? null);
  const [working, setWorking] = useState<string | null>(null);
  const [versionName, setVersionName] = useState("");
  const { ask: confirm, dialog: confirmDialog } = useConfirmDialog();
  const versions = useMemo(() => [...state.versions].sort((a, b) => b.number - a.number), [state.versions]);
  const selected = versions.find((version) => version.id === selectedId) ?? versions[0] ?? null;
  const currentFiles = useMemo(() => new Map(state.files.map((file) => [file.path, file])), [state.files]);

  async function saveManual() {
    if (working) return;
    setWorking("__save__");
    onSaveStateChange?.("saving");
    try {
      const payload = await apiRequest<{ state: WorkspaceState }>(`/api/projects/${projectId}/versions`, {
        method: "POST",
        body: { name: versionName.trim() || undefined },
      });
      onStateChange(payload.state);
      onSaveStateChange?.("saved");
      setVersionName("");
      onSaved("已保存当前项目快照");
      const latest = payload.state.versions[payload.state.versions.length - 1];
      if (latest) setSelectedId(latest.id);
    } catch (error) {
      onSaveStateChange?.("error");
      onError(error instanceof ApiRequestError ? error.message : "保存版本失败");
    } finally {
      setWorking(null);
    }
  }

  async function restore(version: Version) {
    if (busy || working || version.id === state.project.currentVersionId) return;
    if (!version.isRunnable) {
      onError("该版本未通过运行检查，不能回滚");
      return;
    }
    if (
      !(await confirm({
        title: `回滚到版本 #${version.number}「${version.name}」？`,
        description: "回滚前会自动备份当前内容。",
        confirmLabel: "回滚到此版本",
      }))
    ) {
      return;
    }
    setWorking(version.id);
    onSaveStateChange?.("saving");
    try {
      const payload = await apiRequest<{ state: WorkspaceState }>(`/api/projects/${projectId}/versions/restore`, {
        method: "POST",
        body: { versionId: version.id },
      });
      onStateChange(payload.state);
      onSaveStateChange?.("saved");
      setSelectedId(payload.state.project.currentVersionId);
      onSaved(`已回滚到版本 #${version.number}，当前内容已自动备份`);
    } catch (error) {
      onSaveStateChange?.("error");
      onError(error instanceof ApiRequestError ? error.message : "回滚版本失败");
    } finally {
      setWorking(null);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#fbf9f5]">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#e2d8ca] bg-[#fffdf9] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#2a251f] text-[#f9f2e8]">
            <History className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-[#322b24]">版本历史</p>
            <p className="truncate text-[10px] text-[#93897b]">
              共 {state.versions.length} 个可恢复快照，当前文件版本 v{state.project.revision}
            </p>
          </div>
        </div>
        <form
          className="flex min-w-0 items-center gap-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            void saveManual();
          }}
        >
          <input
            value={versionName}
            onChange={(event) => setVersionName(event.target.value)}
            placeholder="版本名称（可选）"
            maxLength={80}
            disabled={busy || working === "__save__"}
            className="h-8 w-40 rounded-lg border border-[#e0d6c8] bg-white px-2.5 text-xs text-[#3c332b] outline-none focus:border-[#b98e66] sm:w-52"
            aria-label="版本名称"
          />
          <button
            type="submit"
            disabled={busy || Boolean(working)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#8e502a] px-3 text-xs font-semibold text-white transition hover:bg-[#753f20] disabled:bg-[#cfc5b8]"
          >
            {working === "__save__" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            保存版本
          </button>
        </form>
      </div>

      <div className="atoms-scrollbar min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
        {versions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#d6cbbb] bg-[#fffdf9] px-5 py-10 text-center">
            <GitBranch className="mx-auto h-7 w-7 text-[#ad9d89]" />
            <p className="mt-3 text-sm font-medium text-[#40372f]">还没有版本记录</p>
            <p className="mt-1 text-xs text-[#857b6e]">完成一次 AI 修改或手动保存后，这里会出现可 Diff、可回滚的版本。</p>
          </div>
        ) : (
          <div className="grid min-h-0 gap-3 xl:grid-cols-[minmax(300px,420px)_minmax(0,1fr)]">
            <div className="space-y-2">
              {versions.map((version) => {
                const active = selected?.id === version.id;
                const isCurrent = state.project.currentVersionId === version.id;
                const source = SOURCE_LABELS[version.source];
                return (
                  <button
                    key={version.id}
                    type="button"
                    onClick={() => setSelectedId(version.id)}
                    className={`block w-full rounded-xl border px-3.5 py-3 text-left transition ${
                      active
                        ? "border-[#bc9878] bg-[#fffaf4] shadow-[0_10px_26px_rgba(70,49,29,0.08)]"
                        : "border-[#e3d9cb] bg-[#fffdf9] hover:border-[#ceb89f]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="shrink-0 font-mono text-[11px] font-semibold text-[#8b4e27]">#{version.number}</span>
                        <span className="truncate text-xs font-semibold text-[#352e27]">{version.name}</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {isCurrent ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#2a251f] px-2 py-0.5 text-[9px] font-medium text-[#fffaf2]">
                            <Check className="h-2.5 w-2.5" />
                            当前
                          </span>
                        ) : null}
                        {version.isRunnable ? null : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#e7bdb5] bg-[#fff3f0] px-1.5 py-0.5 text-[9px] text-[#a33c30]" title="该版本未通过运行检查">
                            <ShieldAlert className="h-2.5 w-2.5" />
                            不可运行
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-[11px] leading-4 text-[#7c7265]">{version.summary || "无摘要"}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-[#948a7d]">
                      <span className={`rounded-full border px-1.5 py-0.5 ${source.className}`}>{source.label}</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock3 className="h-3 w-3" />
                        {formatRelativeTime(version.createdAt)}
                      </span>
                      <span>{version.files.length} 个文件</span>
                      {version.changedFiles.length > 0 ? <span>变更 {version.changedFiles.length} 项</span> : null}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="min-w-0 rounded-xl border border-[#e1d8cb] bg-[#fffdf9]">
              {selected ? (
                <VersionDetail
                  version={selected}
                  isCurrent={state.project.currentVersionId === selected.id}
                  currentFiles={currentFiles}
                  working={working === selected.id}
                  disabled={busy || Boolean(working)}
                  onRestore={() => void restore(selected)}
                />
              ) : null}
            </div>
          </div>
        )}
      </div>
      {confirmDialog}
    </div>
  );
}

function VersionDetail({
  version,
  isCurrent,
  currentFiles,
  working,
  disabled,
  onRestore,
}: {
  version: Version;
  isCurrent: boolean;
  currentFiles: Map<string, { path: string; content: string }>;
  working: boolean;
  disabled: boolean;
  onRestore: () => void;
}) {
  const details = useMemo(() => {
    const before = new Map(version.files.map((file) => [file.path, file.content]));
    const paths = new Set([...before.keys(), ...currentFiles.keys()]);
    return Array.from(paths)
      .sort()
      .map((path) => {
        const oldContent = before.get(path);
        const current = currentFiles.get(path)?.content;
        if (oldContent === current) return { path, status: "same" as const, additions: 0, deletions: 0, hunks: [] as Array<{ added: boolean; removed: boolean; value: string }> };
        const parts = diffLines(oldContent ?? "", current ?? "");
        const additions = parts.filter((part) => part.added).reduce((total, part) => total + (part.count ?? 0), 0);
        const deletions = parts.filter((part) => part.removed).reduce((total, part) => total + (part.count ?? 0), 0);
        const hunks = parts
          .filter((part) => part.added || part.removed)
          .map((part) => ({ added: Boolean(part.added), removed: Boolean(part.removed), value: part.value }));
        const status = oldContent === undefined ? ("added" as const) : current === undefined ? ("removed" as const) : ("changed" as const);
        return { path, status, additions, deletions, hunks };
      });
  }, [version, currentFiles]);

  const changed = details.filter((item) => item.status !== "same");

  return (
    <div className="flex min-h-0 flex-col">
      <div className="border-b border-[#e8e0d5] px-4 py-3.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm font-semibold text-[#302922]">
              <span className="font-mono text-[#8b4e27]">#{version.number}</span>
              {version.name}
            </p>
            <p className="mt-1 text-xs leading-5 text-[#7a7064]">{version.summary || "没有版本摘要"}</p>
            <p className="mt-1.5 text-[10px] text-[#958b7d]">{formatDateTime(version.createdAt)}</p>
          </div>
          <button
            type="button"
            onClick={onRestore}
            disabled={disabled || isCurrent || !version.isRunnable}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[#8e502a] px-3 text-xs font-semibold text-white transition hover:bg-[#753f20] disabled:bg-[#d1c7ba]"
            title={!version.isRunnable ? "不可运行版本不能回滚" : isCurrent ? "这是当前版本" : "回滚到此版本"}
          >
            {working ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
            {isCurrent ? "当前版本" : "回滚到此版本"}
          </button>
        </div>
        {changed.length > 0 ? (
          <p className="mt-3 flex items-center gap-1.5 rounded-lg border border-[#e3d4bf] bg-[#fbf5eb] px-2.5 py-1.5 text-[11px] text-[#795a3a]">
            <ArrowRightLeft className="h-3.5 w-3.5" />
            与当前文件相比，有 {changed.length} 个文件不同
          </p>
        ) : (
          <p className="mt-3 flex items-center gap-1.5 rounded-lg border border-[#c8dfd1] bg-[#f2f9f5] px-2.5 py-1.5 text-[11px] text-[#39715a]">
            <Check className="h-3.5 w-3.5" />
            此版本内容与当前文件完全一致
          </p>
        )}
      </div>

      <div className="atoms-scrollbar max-h-[560px] min-h-0 overflow-y-auto p-3.5">
        {changed.length === 0 ? (
          <p className="text-xs text-[#867c70]">没有需要显示的 Diff。若想比较，请先编辑文件或执行一次新的 AI 修改。</p>
        ) : (
          <div className="space-y-3">
            {changed.map((item) => (
              <div key={item.path} className="overflow-hidden rounded-lg border border-[#e1d8cb]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e8e0d5] bg-[#f8f4ee] px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <FileDiff className="h-3.5 w-3.5 shrink-0 text-[#8a735d]" />
                    <span className="truncate font-mono text-[11px] font-medium text-[#40372f]">{item.path}</span>
                    <span className="rounded bg-[#eee8de] px-1.5 py-0.5 text-[9px] uppercase text-[#7d7163]">
                      {item.status === "added" ? "当前新增" : item.status === "removed" ? "当前已删" : "已修改"}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[10px]">
                    <span className="text-[#3d7b5c]">+{item.additions}</span>{" "}
                    <span className="text-[#b04a3d]">-{item.deletions}</span>
                  </span>
                </div>
                <div className="atoms-scrollbar max-h-64 overflow-auto bg-[#fffefa] p-2 font-mono text-[11px] leading-5">
                  {item.hunks.map((hunk, index) => (
                    <pre
                      key={index}
                      className={`whitespace-pre-wrap break-all rounded px-2 py-0.5 ${
                        hunk.added
                          ? "bg-[#e8f5ed] text-[#245b41]"
                          : hunk.removed
                            ? "bg-[#fbe9e6] text-[#8f382e]"
                            : "text-[#685f54]"
                      }`}
                    >
                      <span className="mr-2 select-none opacity-60">{hunk.added ? "+" : hunk.removed ? "-" : " "}</span>
                      {hunk.value.replace(/\n$/, "")}
                    </pre>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
        {!version.isRunnable ? (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#ecc5bd] bg-[#fff4f1] px-3 py-2 text-[11px] leading-5 text-[#9c3d30]">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            该版本在创建时未通过静态运行检查，只能查看内容，不能回滚或发布。
          </div>
        ) : null}
      </div>
    </div>
  );
}
