"use client";

import { useState } from "react";
import {
  Check,
  Code2,
  FileCode2,
  FileJson2,
  FileText,
  FolderOpen,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type { ProjectFile, WorkspaceState } from "@/lib/types";
import { ApiRequestError, apiRequest, formatBytes, formatRelativeTime } from "@/lib/client/api";
import type { SaveState } from "@/lib/client/workspace";
import { useConfirmDialog } from "@/components/ui/confirm-dialog";

interface FilesPanelProps {
  projectId: string;
  files: ProjectFile[];
  busy?: boolean;
  onStateChange: (next: WorkspaceState) => void;
  onOpenCode: (path: string) => void;
  onSaveStateChange?: (state: SaveState) => void;
  onError: (message: string) => void;
  onSaved: (message: string) => void;
}

const SOURCE_LABELS: Record<ProjectFile["source"], { label: string; className: string }> = {
  ai: { label: "AI 生成", className: "border-[#d9c6e2] bg-[#f7f0fb] text-[#6d4a83]" },
  user: { label: "手动编辑", className: "border-[#c9ddcf] bg-[#f0f8f3] text-[#39715a]" },
  system: { label: "系统恢复", className: "border-[#ddd5ca] bg-[#f7f4ef] text-[#756c60]" },
};

function defaultContentFor(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith(".html")) return "<!-- 新页面片段 -->\n";
  if (lower.endsWith(".css")) return "/* 新样式 */\n";
  if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "// 新脚本\n";
  if (lower.endsWith(".json") || lower.endsWith(".webmanifest")) return "{}\n";
  if (lower.endsWith(".svg")) return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"></svg>\n';
  return "";
}

function fileIcon(file: ProjectFile) {
  if (file.language === "json") return FileJson2;
  if (file.language === "html" || file.language === "xml") return FileCode2;
  return FileText;
}

export function FilesPanel({
  projectId,
  files,
  busy = false,
  onStateChange,
  onOpenCode,
  onSaveStateChange,
  onError,
  onSaved,
}: FilesPanelProps) {
  const [creating, setCreating] = useState(false);
  const [newPath, setNewPath] = useState("");
  const [workingPath, setWorkingPath] = useState<string | null>(null);
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const { ask: confirm, dialog: confirmDialog } = useConfirmDialog();

  const orderedFiles = [...files].sort((a, b) => {
    if (a.path === "index.html") return -1;
    if (b.path === "index.html") return 1;
    return a.path.localeCompare(b.path);
  });

  async function createFile() {
    const path = newPath.trim();
    if (!path) return;
    setWorkingPath("__create__");
    try {
      const payload = await apiRequest<{ state: WorkspaceState; file?: ProjectFile }>(`/api/projects/${projectId}/files`, {
        method: "POST",
        body: { path, content: defaultContentFor(path) },
      });
      onStateChange(payload.state);
      setCreating(false);
      setNewPath("");
      const createdPath = payload.file?.path ?? path;
      onSaved(`已创建 ${createdPath}`);
      onOpenCode(createdPath);
    } catch (error) {
      onError(error instanceof ApiRequestError ? error.message : "创建文件失败");
    } finally {
      setWorkingPath(null);
    }
  }

  async function renameFile(from: string) {
    const to = renameDraft.trim();
    if (!to || to === from) {
      setRenamingPath(null);
      return;
    }
    setWorkingPath(from);
    try {
      const payload = await apiRequest<{ state: WorkspaceState }>(`/api/projects/${projectId}/files/rename`, {
        method: "PATCH",
        body: { from, to },
      });
      onStateChange(payload.state);
      setRenamingPath(null);
      onSaved(`已重命名为 ${to}`);
    } catch (error) {
      onError(error instanceof ApiRequestError ? error.message : "重命名失败");
    } finally {
      setWorkingPath(null);
    }
  }

  async function deleteFile(path: string) {
    if (path === "index.html") {
      onError("入口文件 index.html 不能删除");
      return;
    }
    if (
      !(await confirm({
        title: `删除 ${path}？`,
        description: "删除前会自动保存一个可回滚版本。",
        confirmLabel: "删除文件",
        tone: "danger",
      }))
    ) {
      return;
    }
    setWorkingPath(path);
    onSaveStateChange?.("saving");
    try {
      const payload = await apiRequest<{ state: WorkspaceState }>(`/api/projects/${projectId}/files`, {
        method: "DELETE",
        body: { path },
      });
      onStateChange(payload.state);
      onSaveStateChange?.("saved");
      onSaved(`已删除 ${path}，可在 Versions 中回滚`);
    } catch (error) {
      onSaveStateChange?.("error");
      onError(error instanceof ApiRequestError ? error.message : "删除文件失败");
    } finally {
      setWorkingPath(null);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#fbf9f5]">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#e2d8ca] bg-[#fffdf9] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#e5dccf] bg-[#faf6ef] text-[#8a5c38]">
            <FolderOpen className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-[#322b24]">项目文件</p>
            <p className="truncate text-[10px] text-[#93897b]">
              共 {files.length} 个文件 · 可直接新建、重命名、删除和进入代码编辑
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setCreating((value) => !value)}
          disabled={busy}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#8e502a] px-3 text-xs font-semibold text-white transition hover:bg-[#753f20] disabled:bg-[#cfc5b8]"
        >
          {creating ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          {creating ? "取消" : "新建文件"}
        </button>
      </div>

      {creating ? (
        <form
          className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[#e6d8c7] bg-[#fbf2e7] px-4 py-3"
          onSubmit={(event) => {
            event.preventDefault();
            void createFile();
          }}
        >
          <input
            autoFocus
            value={newPath}
            onChange={(event) => setNewPath(event.target.value)}
            placeholder="例如 sections/team.html 或 styles/extra.css"
            maxLength={180}
            className="h-9 min-w-[220px] flex-1 rounded-lg border border-[#d9c4ad] bg-white px-3 font-mono text-xs text-[#3a3128] outline-none focus:border-[#b98e66] focus:ring-3 focus:ring-[#9b5b2f]/10"
          />
          <button
            type="submit"
            disabled={!newPath.trim() || workingPath === "__create__"}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#2a251f] px-3.5 text-xs font-semibold text-white disabled:bg-[#c6bcaf]"
          >
            {workingPath === "__create__" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            创建并编辑
          </button>
          <span className="w-full text-[10px] text-[#897a68]">
            支持 .html / .css / .js / .json / .svg / .md / .txt 等文本文件，路径必须位于项目目录内。
          </span>
        </form>
      ) : null}

      <div className="atoms-scrollbar min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
        <div className="overflow-hidden rounded-xl border border-[#e1d8cb] bg-[#fffdf9]">
          {orderedFiles.map((file) => {
            const Icon = fileIcon(file);
            const source = SOURCE_LABELS[file.source];
            const isRenaming = renamingPath === file.path;
            const isWorking = workingPath === file.path;
            const size = new Blob([file.content]).size;
            return (
              <div
                key={file.path}
                className="flex items-center gap-3 border-b border-[#eee7dc] px-3 py-2.5 last:border-b-0 hover:bg-[#fcf9f4]"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#e9e1d5] bg-[#faf7f2] text-[#8b6a4c]">
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  {isRenaming ? (
                    <form
                      className="flex items-center gap-1.5"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void renameFile(file.path);
                      }}
                    >
                      <input
                        autoFocus
                        value={renameDraft}
                        onChange={(event) => setRenameDraft(event.target.value)}
                        maxLength={180}
                        className="h-8 min-w-0 flex-1 rounded-lg border border-[#c9a887] bg-white px-2 font-mono text-xs outline-none focus:border-[#9b5b2f]"
                        aria-label="新的文件路径"
                      />
                      <button
                        type="submit"
                        disabled={isWorking}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#8e502a] text-white disabled:opacity-60"
                        aria-label="确认重命名"
                      >
                        {isWorking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingPath(null)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[#776e62] hover:bg-[#f1ebe2]"
                        aria-label="取消重命名"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  ) : (
                    <>
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate font-mono text-xs font-medium text-[#383029]" title={file.path}>
                          {file.path}
                        </span>
                        {file.path === "index.html" ? (
                          <span className="shrink-0 rounded bg-[#2a251f] px-1.5 py-0.5 text-[9px] font-medium text-[#fffaf2]">入口</span>
                        ) : null}
                        <span className={`hidden shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] sm:inline ${source.className}`}>
                          {source.label}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-[10px] text-[#958b7e]">
                        <span>{formatBytes(size)}</span>
                        <span>·</span>
                        <span>{file.language}</span>
                        <span>·</span>
                        <span>更新于 {formatRelativeTime(file.updatedAt)}</span>
                      </div>
                    </>
                  )}
                </div>
                {!isRenaming ? (
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onOpenCode(file.path)}
                      disabled={busy}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#e0d6c8] bg-white px-2.5 text-[11px] font-medium text-[#655b4f] transition hover:border-[#c5ab8f] hover:text-[#824b26] disabled:opacity-50"
                      title="在 Code 中编辑"
                    >
                      <Code2 className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">编辑</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingPath(file.path);
                        setRenameDraft(file.path);
                      }}
                      disabled={busy || isWorking}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#80756a] transition hover:bg-[#f1ebe2] hover:text-[#6d4a2e] disabled:opacity-50"
                      title="重命名"
                      aria-label={`重命名 ${file.path}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteFile(file.path)}
                      disabled={busy || isWorking || file.path === "index.html"}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#9a8578] transition hover:bg-[#fbedeb] hover:text-[#b24638] disabled:cursor-not-allowed disabled:opacity-35"
                      title={file.path === "index.html" ? "入口文件不能删除" : "删除文件"}
                      aria-label={`删除 ${file.path}`}
                    >
                      {isWorking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
        {busy ? (
          <p className="mt-3 rounded-lg border border-[#e3c9aa] bg-[#fbf2e7] px-3 py-2 text-[11px] text-[#86522c]">
            AI 任务正在执行，文件操作暂时锁定。任务完成后即可继续编辑。
          </p>
        ) : null}
      </div>
      {confirmDialog}
    </div>
  );
}
