"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { CircleAlert, Loader2, RotateCcw, WifiOff } from "lucide-react";
import { ApiRequestError, apiRequest } from "@/lib/client/api";
import {
  isTaskActive,
  type PreviewIssue,
  type SaveState,
  type SystemStatus,
  type WorkspaceMode,
} from "@/lib/client/workspace";
import { WorkspaceHeader } from "./WorkspaceHeader";
import { GenerationPreviewPanel } from "./GenerationPreviewPanel";
import { ChatPanel } from "./ChatPanel";
import { PreviewPanel } from "./PreviewPanel";
import { CodePanel } from "./CodePanel";
import { FilesPanel } from "./FilesPanel";
import { ConsolePanel } from "./ConsolePanel";
import { VersionsPanel } from "./VersionsPanel";
import { PublishPanel } from "./PublishPanel";
import type { SelectedElement, WorkspaceState } from "@/lib/types";

interface Notice {
  tone: "success" | "error" | "info";
  text: string;
}

// 默认宽度保证快捷提示条能完整展示前三个建议。
const DEFAULT_CHAT_WIDTH = 512;
const MIN_CHAT_WIDTH = 340;
const MAX_CHAT_WIDTH = 760;

function clampChatWidth(width: number): number {
  const viewportMax = typeof window === "undefined" ? MAX_CHAT_WIDTH : Math.min(MAX_CHAT_WIDTH, Math.max(MIN_CHAT_WIDTH, window.innerWidth - 480));
  return Math.min(Math.max(MIN_CHAT_WIDTH, width), viewportMax);
}

export function ProjectWorkspace({ projectId }: { projectId: string }) {
  const [state, setState] = useState<WorkspaceState | null>(null);
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [mode, setMode] = useState<WorkspaceMode>("preview");
  const [codeFilePath, setCodeFilePath] = useState<string>("index.html");
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [previewStamp, setPreviewStamp] = useState(0);
  const [selectedElement, setSelectedElement] = useState<SelectedElement | null>(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [previewIssues, setPreviewIssues] = useState<PreviewIssue[]>([]);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [chatWidth, setChatWidth] = useState(DEFAULT_CHAT_WIDTH);
  const [resizing, setResizing] = useState(false);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const advancingTaskId = useRef<string | null>(null);

  const showNotice = useCallback((next: Notice) => {
    setNotice(next);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 4500);
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      apiRequest<{ state: WorkspaceState }>(`/api/projects/${projectId}`),
      apiRequest<SystemStatus>("/api/status").catch(() => null),
    ])
      .then(([projectPayload, statusPayload]) => {
        if (cancelled) return;
        setState(projectPayload.state);
        setStatus(statusPayload);
        setLoadError(null);
        setLoading(false);
        const ongoing = projectPayload.state.tasks.find((task) => isTaskActive(task.status));
        if (ongoing) setActiveTaskId(ongoing.id);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const message = error instanceof ApiRequestError ? error.message : "项目加载失败";
        setLoadError(message);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, reloadKey]);

  useEffect(() => {
    return () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!resizing) return;
    const handlePointerMove = (event: PointerEvent) => setChatWidth(clampChatWidth(event.clientX));
    const stop = () => setResizing(false);
    const handleViewportResize = () => setChatWidth((width) => clampChatWidth(width));
    const previousUserSelect = document.body.style.userSelect;
    const previousCursor = document.body.style.cursor;
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    window.addEventListener("blur", stop);
    window.addEventListener("resize", handleViewportResize);
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      window.removeEventListener("blur", stop);
      window.removeEventListener("resize", handleViewportResize);
      document.body.style.userSelect = previousUserSelect;
      document.body.style.cursor = previousCursor;
    };
  }, [resizing]);

  const startResizing = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    setResizing(true);
  }, []);

  const handleResizeKey = useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      setChatWidth((width) => clampChatWidth(width - 24));
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      setChatWidth((width) => clampChatWidth(width + 24));
    } else if (event.key === "Home") {
      event.preventDefault();
      setChatWidth(DEFAULT_CHAT_WIDTH);
    }
  }, []);

  const bumpPreview = useCallback(() => {
    setPreviewIssues([]);
    setPreviewStamp((value) => value + 1);
  }, []);

  const activeTask = state?.tasks.find((task) => task.id === activeTaskId) ?? null;
  const activeTaskRunning = activeTask ? isTaskActive(activeTask.status) : false;

  useEffect(() => {
    if (!activeTaskId || !activeTaskRunning) return;
    let cancelled = false;
    const timer = setInterval(async () => {
      try {
        const payload = await apiRequest<{ state: WorkspaceState }>(`/api/projects/${projectId}`);
        if (cancelled) return;
        setState(payload.state);
        const task = payload.state.tasks.find((item) => item.id === activeTaskId);
        if (!task || !isTaskActive(task.status)) {
          setActiveTaskId(null);
          bumpPreview();
          if (task?.status === "failed") {
            showNotice({ tone: "error", text: task.error ?? "任务执行失败，原项目内容已保留" });
          } else if (task?.status === "cancelled") {
            showNotice({ tone: "info", text: "任务已停止，项目保持停止前的状态" });
          }
        }
      } catch {
        // 网络短暂波动时继续轮询，不打断进行中的任务。
      }
    }, 900);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [activeTaskId, activeTaskRunning, projectId, bumpPreview, showNotice]);

  useEffect(() => {
    if (!activeTaskId) return;
    const task = state?.tasks.find((item) => item.id === activeTaskId);
    if (!task || !isTaskActive(task.status) || task.awaitingStage !== "generate") return;
    if (advancingTaskId.current === activeTaskId) return;
    advancingTaskId.current = activeTaskId;
    void (async () => {
      try {
        const payload = await apiRequest<{ state: WorkspaceState; started?: boolean }>(
          `/api/projects/${projectId}/advance`,
          { method: "POST" },
        );
        setState(payload.state);
      } catch (error) {
        advancingTaskId.current = null;
        showNotice({ tone: "error", text: error instanceof Error ? error.message : "继续生成失败" });
        setReloadKey((value) => value + 1);
      }
    })();
  }, [activeTaskId, state, projectId, showNotice]);

  const handleRename = useCallback(
    async (name: string) => {
      setSaveState("saving");
      try {
        const payload = await apiRequest<{ state: WorkspaceState }>(`/api/projects/${projectId}`, {
          method: "PATCH",
          body: { name },
        });
        setState(payload.state);
        setSaveState("saved");
        showNotice({ tone: "success", text: "项目名称已保存" });
      } catch (error) {
        setSaveState("error");
        showNotice({ tone: "error", text: error instanceof Error ? error.message : "重命名失败" });
        throw error;
      }
    },
    [projectId, showNotice],
  );

  const handleSend = useCallback(
    async (content: string, element: SelectedElement | null) => {
      const payload = await apiRequest<{ state: WorkspaceState; taskId: string }>(`/api/projects/${projectId}/messages`, {
        method: "POST",
        body: { content, selectedElement: element },
      });
      setState(payload.state);
      setSelectedElement(null);
      setSelectionMode(false);
      setActiveTaskId(payload.taskId);
      const task = payload.state.tasks.find((item) => item.id === payload.taskId);
      if (task && !isTaskActive(task.status)) bumpPreview();
      showNotice({ tone: "info", text: "指令已提交，正在分析并修改项目" });
    },
    [projectId, bumpPreview, showNotice],
  );

  const handleCancelTask = useCallback(
    async (taskId: string) => {
      try {
        const payload = await apiRequest<{ state: WorkspaceState }>(
          `/api/projects/${projectId}/tasks/${taskId}/cancel`,
          { method: "POST" },
        );
        setState(payload.state);
        const task = payload.state.tasks.find((item) => item.id === taskId);
        if (!task || !isTaskActive(task.status)) {
          setActiveTaskId(null);
          bumpPreview();
          showNotice({ tone: "info", text: "已请求停止任务" });
        }
      } catch (error) {
        showNotice({ tone: "error", text: error instanceof Error ? error.message : "停止任务失败" });
      }
    },
    [projectId, bumpPreview, showNotice],
  );

  const handleRetryGeneration = useCallback(
    async () => {
      try {
        const payload = await apiRequest<{ state: WorkspaceState; taskId: string }>(`/api/projects/${projectId}/retry`, {
          method: "POST",
        });
        setState(payload.state);
        setActiveTaskId(payload.taskId);
        showNotice({ tone: "info", text: "已重新开始生成" });
      } catch (error) {
        showNotice({ tone: "error", text: error instanceof Error ? error.message : "重试生成失败" });
      }
    },
    [projectId, showNotice],
  );

  const applyState = useCallback(
    (next: WorkspaceState, options?: { preview?: boolean }) => {
      setState(next);
      if (options?.preview !== false) bumpPreview();
    },
    [bumpPreview],
  );

  if (loading) {
    return <WorkspaceSkeleton />;
  }

  if (loadError || !state) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#f7f4ee] px-5">
        <div className="w-full max-w-md rounded-2xl border border-[#e2d8c9] bg-[#fffdf9] p-7 text-center shadow-[0_22px_60px_rgba(55,41,24,0.1)]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#fbede8] text-[#b24638]">
            {loadError && loadError.includes("连接") ? <WifiOff className="h-6 w-6" /> : <CircleAlert className="h-6 w-6" />}
          </div>
          <h1 className="mt-4 text-lg font-semibold text-[#2a241e]">没有打开这个项目</h1>
          <p className="mt-2 text-sm leading-6 text-[#786f63]">{loadError ?? "项目不存在，可能已被删除或链接有误。"}</p>
          <div className="mt-6 flex justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setLoadError(null);
                setReloadKey((value) => value + 1);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#d9cfc0] bg-white px-3.5 text-sm font-medium text-[#5e554a] hover:border-[#c5ad92]"
            >
              <RotateCcw className="h-4 w-4" />
              重试
            </button>
            <Link
              href="/"
              className="inline-flex h-9 items-center rounded-lg bg-[#8e502a] px-3.5 text-sm font-medium text-white hover:bg-[#753f20]"
            >
              返回项目列表
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const { project } = state;
  const previewReady = state.versions.length > 0 && Boolean(project.currentVersionId);

  return (
    <div className="flex min-h-dvh flex-col overflow-x-hidden bg-[#f7f4ee] text-[#211d17] lg:h-dvh lg:overflow-hidden">
      <WorkspaceHeader
        project={project}
        mode={mode}
        previewReady={previewReady}
        saveState={saveState}
        onModeChange={setMode}
        onRename={handleRename}
        onRefreshPreview={bumpPreview}
      />
      <main
        className="atoms-workspace-grid min-h-0 flex-1"
        style={{ "--atoms-chat-width": `${chatWidth}px` } as CSSProperties}
      >
        {resizing ? <div aria-hidden="true" className="fixed inset-0 z-[70] cursor-col-resize" /> : null}
        <section className="relative flex min-h-0 min-w-0 flex-col border-b border-[#ddd4c6] bg-[#fffdf9]/75 lg:border-b-0 lg:border-r">
          <ChatPanel
            state={state}
            status={status}
            selectedElement={selectedElement}
            activeTaskId={activeTaskId}
            onSend={handleSend}
            onCancelTask={handleCancelTask}
            onRetryGeneration={handleRetryGeneration}
            onClearSelection={() => {
              setSelectedElement(null);
              setSelectionMode(false);
            }}
            onViewCode={(path) => {
              setCodeFilePath(path);
              setMode("code");
            }}
          />
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="调整对话区宽度"
            aria-valuemin={MIN_CHAT_WIDTH}
            aria-valuemax={MAX_CHAT_WIDTH}
            aria-valuenow={Math.round(chatWidth)}
            tabIndex={0}
            title="拖动调整对话区宽度，双击恢复默认"
            onPointerDown={startResizing}
            onDoubleClick={() => setChatWidth(DEFAULT_CHAT_WIDTH)}
            onKeyDown={handleResizeKey}
            className={`group absolute right-0 top-0 z-30 hidden h-full w-2 translate-x-1/2 cursor-col-resize touch-none select-none outline-none lg:block ${
              resizing ? "bg-[#eadfce]/80" : "bg-transparent"
            }`}
          >
            <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-[#dcd1c2]" />
            <span className="absolute left-1/2 top-1/2 h-9 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#b8a48d] opacity-0 transition group-hover:opacity-100" />
          </div>
        </section>
        <section className="flex min-h-0 min-w-0 flex-col overflow-hidden bg-[#f7f4ee]">
          {mode === "preview" ? (
            state.versions.length === 0 ? (
              <GenerationPreviewPanel task={activeTask ?? state.tasks[0] ?? null} />
            ) : (
              <PreviewPanel
                projectId={projectId}
                project={project}
                previewStamp={previewStamp}
                selectedElement={selectedElement}
                selectionMode={selectionMode}
                onToggleSelectionMode={() => setSelectionMode((value) => !value)}
                onSelectElement={(element) => {
                  setSelectedElement(element);
                  setSelectionMode(false);
                  showNotice({ tone: "info", text: "已选中页面元素，可在左侧描述你想怎么改" });
                }}
                onClearSelection={() => {
                  setSelectedElement(null);
                  setSelectionMode(false);
                }}
                onRefresh={bumpPreview}
                onIssue={(issue) => setPreviewIssues((items) => [...items.slice(-49), issue])}
                onCopyUrl={(text) => showNotice({ tone: "success", text })}
              />
            )
          ) : null}
          {mode === "code" ? (
            <CodePanel
              key={codeFilePath}
              projectId={projectId}
              files={state.files}
              initialPath={codeFilePath}
              onSaveStateChange={setSaveState}
              onStateChange={(next) => applyState(next)}
              onSaved={() => showNotice({ tone: "success", text: "文件已保存并生成版本，预览已更新" })}
            />
          ) : null}
          {mode === "files" ? (
            <FilesPanel
              projectId={projectId}
              files={state.files}
              busy={activeTaskRunning}
              onStateChange={(next) => applyState(next)}
              onOpenCode={(path) => {
                setCodeFilePath(path);
                setMode("code");
              }}
              onError={(text) => showNotice({ tone: "error", text })}
              onSaved={(text) => showNotice({ tone: "success", text })}
            />
          ) : null}
          {mode === "console" ? (
            <ConsolePanel
              projectId={projectId}
              state={state}
              previewIssues={previewIssues}
              onOpenPreview={() => setMode("preview")}
              onFixWithAi={(prompt) => {
                setMode("preview");
                void handleSend(prompt, null).catch((error: unknown) => {
                  showNotice({ tone: "error", text: error instanceof Error ? error.message : "发送修复指令失败" });
                });
              }}
            />
          ) : null}
          {mode === "versions" ? (
            <VersionsPanel
              projectId={projectId}
              state={state}
              busy={activeTaskRunning}
              onStateChange={(next) => applyState(next)}
              onError={(text) => showNotice({ tone: "error", text })}
              onSaved={(text) => showNotice({ tone: "success", text })}
            />
          ) : null}
          {mode === "publish" ? (
            <PublishPanel
              projectId={projectId}
              state={state}
              status={status}
              onStateChange={(next) => setState(next)}
              onError={(text) => showNotice({ tone: "error", text })}
              onSaved={(text) => showNotice({ tone: "success", text })}
            />
          ) : null}
        </section>
      </main>

      {notice ? (
        <div
          className={`pointer-events-none fixed bottom-5 left-1/2 z-50 max-w-[90vw] -translate-x-1/2 rounded-xl border px-4 py-2.5 text-sm shadow-[0_16px_40px_rgba(42,32,20,0.18)] ${
            notice.tone === "error"
              ? "border-[#e3b9b1] bg-[#fff6f4] text-[#9b352a]"
              : notice.tone === "success"
                ? "border-[#c6decf] bg-[#f2faf5] text-[#2c6b4e]"
                : "border-[#dfd2be] bg-[#fffdf8] text-[#5b4a38]"
          }`}
          role="status"
        >
          {notice.text}
        </div>
      ) : null}
    </div>
  );
}

function WorkspaceSkeleton() {
  return (
    <div className="flex min-h-dvh flex-col bg-[#f7f4ee]">
      <div className="flex h-24 items-center justify-between border-b border-[#ddd4c6] bg-[#fffdf9] px-5">
        <div className="flex items-center gap-3">
          <div className="atoms-shimmer h-8 w-8 rounded-lg" />
          <div className="atoms-shimmer h-4 w-40 rounded" />
        </div>
        <div className="atoms-shimmer h-8 w-24 rounded-lg" />
      </div>
      <div className="atoms-workspace-grid flex-1">
        <div className="border-r border-[#ddd4c6] bg-[#fffdf9] p-5">
          <div className="atoms-shimmer h-4 w-28 rounded" />
          <div className="atoms-shimmer mt-4 h-24 w-full rounded-xl" />
          <div className="atoms-shimmer mt-5 h-20 w-4/5 rounded-xl" />
          <div className="mt-8 flex items-center gap-2 text-xs text-[#847a6d]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            正在载入项目文件与对话…
          </div>
        </div>
        <div className="flex items-center justify-center bg-[#f3efe8]">
          <div className="atoms-shimmer h-[68%] w-[82%] rounded-2xl" />
        </div>
      </div>
    </div>
  );
}
