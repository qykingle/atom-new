"use client";

import { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Code2,
  FileCode2,
  HardDriveDownload,
  Loader2,
  Save,
} from "lucide-react";
import type { ProjectFile, WorkspaceState } from "@/lib/types";
import { ApiRequestError, apiRequest, formatBytes } from "@/lib/client/api";
import type { SaveState } from "@/lib/client/workspace";

interface CodePanelProps {
  projectId: string;
  files: ProjectFile[];
  initialPath?: string;
  onStateChange: (next: WorkspaceState) => void;
  onSaveStateChange: (state: SaveState) => void;
  onSaved: () => void;
}

function initialSelection(files: ProjectFile[], initialPath?: string): ProjectFile | null {
  if (initialPath) {
    const target = files.find((file) => file.path === initialPath);
    if (target) return target;
  }
  return files.find((file) => file.path === "index.html") ?? files[0] ?? null;
}

export function CodePanel({
  projectId,
  files,
  initialPath,
  onStateChange,
  onSaveStateChange,
  onSaved,
}: CodePanelProps) {
  const orderedFiles = useMemo(
    () => [...files].sort((a, b) => {
      if (a.path === "index.html") return -1;
      if (b.path === "index.html") return 1;
      return a.path.localeCompare(b.path);
    }),
    [files],
  );
  const first = initialSelection(orderedFiles, initialPath);
  const [selectedPath, setSelectedPath] = useState(first?.path ?? "");
  const [draft, setDraft] = useState(first?.content ?? "");
  const [savedContent, setSavedContent] = useState(first?.content ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lineNumbersRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const activeFile = orderedFiles.find((file) => file.path === selectedPath) ?? null;
  const dirty = draft !== savedContent;
  const lineCount = Math.max(draft.split("\n").length, 1);
  const lineNumbers = useMemo(() => Array.from({ length: lineCount }, (_, index) => index + 1), [lineCount]);
  const byteSize = useMemo(() => new Blob([draft]).size, [draft]);

  function selectFile(path: string) {
    if (path === selectedPath) return;
    if (dirty && !window.confirm("当前文件有未保存的修改，确定要放弃并切换文件吗？")) return;
    const next = orderedFiles.find((file) => file.path === path);
    if (!next) return;
    setSelectedPath(next.path);
    setDraft(next.content);
    setSavedContent(next.content);
    setError(null);
    onSaveStateChange("saved");
  }

  async function save() {
    if (!activeFile || saving) return;
    if (!dirty) {
      onSaved();
      return;
    }
    setSaving(true);
    setError(null);
    onSaveStateChange("saving");
    try {
      const payload = await apiRequest<{ state: WorkspaceState; changedFiles: string[] }>(
        `/api/projects/${projectId}/files`,
        {
          method: "PUT",
          body: { path: activeFile.path, content: draft },
        },
      );
      setSavedContent(draft);
      onSaveStateChange("saved");
      onStateChange(payload.state);
      onSaved();
    } catch (saveError) {
      onSaveStateChange("error");
      setError(saveError instanceof ApiRequestError ? saveError.message : "保存失败，请稍后重试");
    } finally {
      setSaving(false);
    }
  }

  function handleEditorKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      void save();
      return;
    }
    if (event.key === "Tab") {
      event.preventDefault();
      const target = event.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const next = `${draft.slice(0, start)}  ${draft.slice(end)}`;
      setDraft(next);
      requestAnimationFrame(() => {
        target.selectionStart = start + 2;
        target.selectionEnd = start + 2;
      });
    }
  }

  if (orderedFiles.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center p-8 text-sm text-[#7c7265]">
        项目里还没有文件，请先在 Files 中新建 index.html。
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[#fbf9f5]">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#e2d8ca] bg-[#fffdf9] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#2a251f] text-[#f9f2e8]">
            <Code2 className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-[#322b24]">代码编辑</p>
            <p className="truncate text-[10px] text-[#93897b]">直接编辑项目源文件，保存后生成版本并刷新预览</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {dirty ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#e3c9aa] bg-[#fbf0e3] px-2 py-1 text-[10px] font-medium text-[#8a532a]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#b06a34]" />
              未保存
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#c8dfd1] bg-[#f2f9f5] px-2 py-1 text-[10px] font-medium text-[#38715a]">
              <Check className="h-3 w-3" />
              已同步
            </span>
          )}
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving || !dirty}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#8e502a] px-3 text-xs font-semibold text-white transition hover:bg-[#753f20] disabled:bg-[#cfc5b8]"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            保存并运行
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        <aside className="atoms-scrollbar flex w-40 shrink-0 flex-col overflow-y-auto border-r border-[#e2d8ca] bg-[#f6f1e8] sm:w-52">
          <div className="border-b border-[#e6ded2] px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-[#94897b]">
            项目文件 · {orderedFiles.length}
          </div>
          {orderedFiles.map((file) => (
            <button
              key={file.path}
              type="button"
              onClick={() => selectFile(file.path)}
              className={`flex items-center gap-2 border-b border-[#ece5da] px-3 py-2 text-left font-mono text-[11px] transition ${
                file.path === selectedPath
                  ? "bg-[#fffdf9] text-[#8b4e27] shadow-[inset_3px_0_0_#9b5b2f]"
                  : "text-[#665c50] hover:bg-[#fbf8f2] hover:text-[#3d342c]"
              }`}
              title={file.path}
            >
              <FileCode2 className="h-3.5 w-3.5 shrink-0 opacity-75" />
              <span className="truncate">{file.path}</span>
              {file.path === selectedPath && dirty ? <span className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-[#b06a34]" /> : null}
            </button>
          ))}
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#e5ddd1] bg-[#fdfbf7] px-3 py-1.5">
            <div className="flex min-w-0 items-center gap-2">
              <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[#8e7a65]" />
              <span className="truncate font-mono text-[11px] font-medium text-[#4a4238]">{activeFile?.path}</span>
              <span className="rounded bg-[#f0ebe2] px-1.5 py-0.5 text-[9px] uppercase text-[#857a6c]">
                {activeFile?.language ?? "text"}
              </span>
            </div>
            <span className="hidden shrink-0 text-[10px] text-[#978d80] sm:inline">Ctrl / ⌘ + S 保存</span>
          </div>

          {error ? (
            <div className="flex shrink-0 items-start gap-2 border-b border-[#ecc5bd] bg-[#fff4f1] px-3 py-2 text-xs text-[#a23c30]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {error}
            </div>
          ) : null}

          <div className="flex min-h-0 flex-1 overflow-hidden bg-[#fffefa]">
            <div
              ref={lineNumbersRef}
              aria-hidden
              className="atoms-scrollbar w-11 shrink-0 select-none overflow-hidden border-r border-[#eee8de] bg-[#f8f4ed] py-3 text-right font-mono text-[11px] leading-[22px] text-[#b3a898]"
            >
              {lineNumbers.map((number) => (
                <div key={number} className="pr-2">
                  {number}
                </div>
              ))}
            </div>
            <textarea
              ref={textareaRef}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onScroll={(event) => {
                if (lineNumbersRef.current) lineNumbersRef.current.scrollTop = event.currentTarget.scrollTop;
              }}
              onKeyDown={handleEditorKeyDown}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              wrap="off"
              aria-label={`编辑 ${activeFile?.path ?? "文件"}`}
              className="atoms-scrollbar min-h-0 flex-1 resize-none overflow-auto whitespace-pre bg-transparent px-3 py-3 font-mono text-[12px] leading-[22px] text-[#2e2924] outline-none"
            />
          </div>

          <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[#e5ddd1] bg-[#fbf8f3] px-3 py-1.5 text-[10px] text-[#8d8274]">
            <div className="flex items-center gap-3">
              <span>{lineCount} 行</span>
              <span>{draft.length} 字符</span>
              <span className="inline-flex items-center gap-1">
                <HardDriveDownload className="h-3 w-3" />
                {formatBytes(byteSize)}
              </span>
            </div>
            <span>文件上限 512 KB · 保存前自动保留旧版本</span>
          </div>
        </div>
      </div>
    </div>
  );
}
