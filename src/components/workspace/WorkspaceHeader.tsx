"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  CircleAlert,
  Code2,
  Download,
  ExternalLink,
  Eye,
  Files,
  History,
  Loader2,
  Pencil,
  Rocket,
  Settings,
  SquareTerminal,
  X,
} from "lucide-react";
import type { Project } from "@/lib/types";
import type { SaveState, WorkspaceMode } from "@/lib/client/workspace";

const MODES: Array<{ id: WorkspaceMode; label: string; icon: typeof Eye }> = [
  { id: "preview", label: "Preview", icon: Eye },
  { id: "code", label: "Code", icon: Code2 },
  { id: "files", label: "Files", icon: Files },
  { id: "console", label: "Console", icon: SquareTerminal },
  { id: "versions", label: "Versions", icon: History },
  { id: "publish", label: "Publish", icon: Rocket },
];

const PROJECT_TYPES: Record<Project["projectType"], string> = {
  company_site: "企业官网",
  landing_page: "活动落地页",
  web_app: "工作台应用",
};

interface WorkspaceHeaderProps {
  project: Project;
  mode: WorkspaceMode;
  saveState: SaveState;
  onModeChange: (mode: WorkspaceMode) => void;
  onRename: (name: string) => Promise<void>;
  onRefreshPreview: () => void;
}

export function WorkspaceHeader({
  project,
  mode,
  saveState,
  onModeChange,
  onRename,
  onRefreshPreview,
}: WorkspaceHeaderProps) {
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(project.name);
  const [renaming, setRenaming] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  async function submitRename() {
    const name = draftName.trim();
    if (!name || name === project.name) {
      setEditing(false);
      setDraftName(project.name);
      return;
    }
    setRenaming(true);
    try {
      await onRename(name);
      setEditing(false);
    } catch {
      setDraftName(project.name);
      setEditing(false);
    } finally {
      setRenaming(false);
    }
  }

  return (
    <header className="shrink-0 border-b border-[#ddd4c6] bg-[#fffdf9]/95 backdrop-blur-xl">
      <div className="flex h-14 items-center justify-between gap-3 px-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            href="/"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#e1d8ca] bg-[#faf7f1] text-[#6c6357] transition hover:border-[#cdbba5] hover:text-[#8b4e27]"
            aria-label="返回项目列表"
            title="返回项目列表"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="flex min-w-0 items-center gap-2">
            <span className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#231f1a] text-[#f8f3ea] sm:flex">
              <span className="text-[11px] font-bold">A</span>
            </span>
            {editing ? (
              <form
                className="flex items-center gap-1"
                onSubmit={(event) => {
                  event.preventDefault();
                  void submitRename();
                }}
              >
                <input
                  autoFocus
                  value={draftName}
                  onChange={(event) => setDraftName(event.target.value)}
                  maxLength={80}
                  className="h-8 w-44 rounded-lg border border-[#cda77f] bg-white px-2.5 text-sm outline-none ring-3 ring-[#a9663a]/10 sm:w-60"
                />
                <button
                  type="submit"
                  disabled={renaming}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#8e502a] text-white disabled:opacity-60"
                  aria-label="保存项目名称"
                >
                  {renaming ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDraftName(project.name);
                    setEditing(false);
                  }}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#776e62] hover:bg-[#f1ebe2]"
                  aria-label="取消重命名"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setDraftName(project.name);
                  setEditing(true);
                }}
                className="group flex min-w-0 items-center gap-1.5 rounded-lg px-1 py-0.5 text-left transition hover:bg-[#f5efe6]"
                title="点击重命名项目"
              >
                <span className="truncate text-sm font-semibold text-[#28221c]">{project.name}</span>
                <Pencil className="h-3 w-3 shrink-0 text-[#a49a8c] opacity-0 transition group-hover:opacity-100" />
              </button>
            )}
            <span className="hidden rounded-full border border-[#e2d8ca] bg-[#faf7f2] px-2 py-0.5 text-[10px] font-medium text-[#7c7266] md:inline-flex">
              {PROJECT_TYPES[project.projectType]}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <SaveIndicator state={saveState} />
          <button
            type="button"
            onClick={onRefreshPreview}
            className="hidden h-8 items-center gap-1.5 rounded-lg border border-[#ddd4c7] bg-white px-2.5 text-xs font-medium text-[#625a50] transition hover:border-[#cbb69f] hover:text-[#804820] md:inline-flex"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            刷新预览
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setExportOpen((value) => !value)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#ddd4c7] bg-white px-2.5 text-xs font-medium text-[#625a50] transition hover:border-[#cbb69f] hover:text-[#804820]"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">导出</span>
              <ChevronDown className="h-3 w-3" />
            </button>
            {exportOpen ? (
              <>
                <button
                  type="button"
                  className="fixed inset-0 z-30 cursor-default"
                  onClick={() => setExportOpen(false)}
                  aria-label="关闭导出菜单"
                />
                <div className="absolute right-0 top-10 z-40 w-52 overflow-hidden rounded-xl border border-[#d9cfc0] bg-[#fffdf9] p-1.5 shadow-[0_18px_44px_rgba(55,41,24,0.16)]">
                  <a
                    href={`/api/projects/${project.id}/download`}
                    className="flex items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition hover:bg-[#f4eee4]"
                    onClick={() => setExportOpen(false)}
                  >
                    <Download className="mt-0.5 h-4 w-4 text-[#8e502a]" />
                    <span>
                      <span className="block text-xs font-semibold text-[#2d2721]">导出项目 JSON</span>
                      <span className="mt-0.5 block text-[10px] leading-4 text-[#83796d]">含当前文件与版本摘要</span>
                    </span>
                  </a>
                  <a
                    href={`/api/projects/${project.id}/download?format=html`}
                    className="flex items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition hover:bg-[#f4eee4]"
                    onClick={() => setExportOpen(false)}
                  >
                    <Code2 className="mt-0.5 h-4 w-4 text-[#8e502a]" />
                    <span>
                      <span className="block text-xs font-semibold text-[#2d2721]">导出单文件 HTML</span>
                      <span className="mt-0.5 block text-[10px] leading-4 text-[#83796d]">内联资源，可直接打开</span>
                    </span>
                  </a>
                </div>
              </>
            ) : null}
          </div>
          <a
            href={`/api/projects/${project.id}/preview`}
            target="_blank"
            rel="noreferrer"
            className="hidden h-8 items-center gap-1.5 rounded-lg border border-[#ddd4c7] bg-white px-2.5 text-xs font-medium text-[#625a50] transition hover:border-[#cbb69f] hover:text-[#804820] lg:inline-flex"
          >
            <Eye className="h-3.5 w-3.5" />
            新窗口
          </a>
          <Link
            href="/settings"
            className="hidden h-8 w-8 items-center justify-center rounded-lg border border-[#ddd4c7] bg-white text-[#625a50] transition hover:border-[#cbb69f] hover:text-[#804820] sm:inline-flex"
            aria-label="模型设置"
            title="模型设置"
          >
            <Settings className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={() => onModeChange("publish")}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#8e502a] px-3 text-xs font-semibold text-white shadow-sm transition hover:bg-[#753f20]"
          >
            <Rocket className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">发布</span>
          </button>
        </div>
      </div>

      <nav className="atoms-scrollbar flex h-10 items-center gap-1 overflow-x-auto border-t border-[#ece4d8] px-3 sm:px-4" aria-label="工作区模式">
        {MODES.map((item) => {
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onModeChange(item.id)}
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition ${
                active
                  ? "bg-[#2a251f] text-[#fffaf2] shadow-sm"
                  : "text-[#756c61] hover:bg-[#f1ebe2] hover:text-[#332c25]"
              }`}
            >
              <item.icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}

function SaveIndicator({ state }: { state: SaveState }) {
  if (state === "saving") {
    return (
      <span className="hidden items-center gap-1.5 text-[11px] text-[#8a6a4a] sm:inline-flex">
        <Loader2 className="h-3 w-3 animate-spin" />
        保存中
      </span>
    );
  }
  if (state === "error") {
    return (
      <span className="hidden items-center gap-1.5 text-[11px] text-[#b24638] sm:inline-flex">
        <CircleAlert className="h-3 w-3" />
        保存失败
      </span>
    );
  }
  return (
    <span className="hidden items-center gap-1.5 text-[11px] text-[#5e7e6c] sm:inline-flex">
      <Check className="h-3 w-3" />
      已保存
    </span>
  );
}
