"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  CircleAlert,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  Monitor,
  MousePointer2,
  RefreshCw,
  Smartphone,
  Tablet,
} from "lucide-react";
import type { Project, SelectedElement } from "@/lib/types";
import type { PreviewIssue } from "@/lib/client/workspace";
import { Select } from "@/components/ui/select";

type Device = "desktop" | "tablet" | "mobile";

interface PreviewPanelProps {
  projectId: string;
  project: Project;
  previewStamp: number;
  selectedElement: SelectedElement | null;
  selectionMode: boolean;
  onToggleSelectionMode: () => void;
  onSelectElement: (element: SelectedElement) => void;
  onClearSelection: () => void;
  onRefresh: () => void;
  onIssue: (issue: PreviewIssue) => void;
  onCopyUrl: (message: string) => void;
}

const DEVICES: Array<{ id: Device; label: string; icon: typeof Monitor; width: number | null }> = [
  { id: "desktop", label: "桌面", icon: Monitor, width: null },
  { id: "tablet", label: "平板", icon: Tablet, width: 820 },
  { id: "mobile", label: "手机", icon: Smartphone, width: 390 },
];

const ZOOMS = [0.5, 0.75, 1, 1.25];
const ZOOM_OPTIONS = ZOOMS.map((value) => ({ value: String(value), label: `${Math.round(value * 100)}%` }));

export function PreviewPanel({
  projectId,
  project,
  previewStamp,
  selectedElement,
  selectionMode,
  onToggleSelectionMode,
  onSelectElement,
  onClearSelection,
  onRefresh,
  onIssue,
  onCopyUrl,
}: PreviewPanelProps) {
  const [device, setDevice] = useState<Device>("desktop");
  const [zoom, setZoom] = useState(1);
  const activeDevice = DEVICES.find((item) => item.id === device) ?? DEVICES[0];
  // project.revision 在任务进度更新时也会递增，不能用来判断文件是否变化；
  // 只有 currentVersionId（或显式刷新 previewStamp）变化才重建 iframe，避免轮询时预览闪动。
  const previewContentVersion = project.currentVersionId ?? project.revision;
  const previewPath = `/api/projects/${projectId}/preview?rev=${previewContentVersion}-${previewStamp}`;

  useEffect(() => {
    if (!selectionMode) return;
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") onToggleSelectionMode();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [selectionMode, onToggleSelectionMode]);

  async function copyPreviewLink() {
    try {
      const url = new URL(previewPath, window.location.origin).toString();
      await navigator.clipboard.writeText(url);
      onCopyUrl("预览链接已复制");
    } catch {
      onCopyUrl("复制失败，请使用「新窗口」打开后复制地址");
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#e2d8ca] bg-[#fffdf9]/95 px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#e5dccf] bg-[#faf6ef] text-[#8a5c38]">
            <Monitor className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-[#322b24]">实时预览</p>
            <p className="truncate text-[10px] text-[#93897b]">沙盒隔离 · v{project.revision}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex h-8 items-center rounded-lg border border-[#e0d6c8] bg-[#faf7f2] p-0.5" role="group" aria-label="预览设备尺寸">
            {DEVICES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setDevice(item.id)}
                className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition ${
                  device === item.id
                    ? "bg-white text-[#2f2821] shadow-sm"
                    : "text-[#81776a] hover:text-[#4f4439]"
                }`}
                title={item.width ? `${item.label} · ${item.width}px` : "自适应当前面板宽度"}
              >
                <item.icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            ))}
          </div>

          <Select
            value={String(zoom)}
            onValueChange={(value) => setZoom(Number(value))}
            options={ZOOM_OPTIONS}
            ariaLabel="预览缩放"
            className="h-8 w-[74px] border border-[#e0d6c8] bg-[#faf7f2] px-2 text-[11px] text-[#6a6054] hover:border-[#cdbba5]"
          />

          <button
            type="button"
            onClick={onToggleSelectionMode}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition ${
              selectionMode
                ? "border-[#b47544] bg-[#8e502a] text-white shadow-sm"
                : "border-[#e0d6c8] bg-white text-[#665c50] hover:border-[#c5ab8f] hover:text-[#804820]"
            }`}
            title="选中页面中的元素，让 AI 只修改它"
          >
            <MousePointer2 className="h-3.5 w-3.5" />
            选择元素
          </button>

          <button
            type="button"
            onClick={onRefresh}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#e0d6c8] bg-white text-[#665c50] transition hover:border-[#c5ab8f] hover:text-[#804820]"
            title="刷新预览"
            aria-label="刷新预览"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void copyPreviewLink()}
            className="hidden h-8 w-8 items-center justify-center rounded-lg border border-[#e0d6c8] bg-white text-[#665c50] transition hover:border-[#c5ab8f] hover:text-[#804820] sm:flex"
            title="复制预览链接"
            aria-label="复制预览链接"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <a
            href={previewPath}
            target="_blank"
            rel="noreferrer"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#e0d6c8] bg-white text-[#665c50] transition hover:border-[#c5ab8f] hover:text-[#804820]"
            title="在新窗口打开预览"
            aria-label="在新窗口打开预览"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {selectionMode ? (
        <div className="flex shrink-0 items-center justify-center gap-2 border-b border-[#e6c8a8] bg-[#fbf0e3] px-3 py-2 text-[11px] font-medium text-[#7c4a25]">
          <MousePointer2 className="h-3.5 w-3.5" />
          请点击预览页面中的任意元素进行选择，按 Esc 退出
        </div>
      ) : null}

      <div className="atoms-grid-bg relative min-h-0 flex-1 overflow-auto p-3 sm:p-5">
        <div className="mx-auto flex min-h-full justify-center">
          <div
            className="relative shrink-0"
            style={{
              width: activeDevice.width ? `${activeDevice.width}px` : "100%",
              zoom,
            }}
          >
            <div
              className={`relative overflow-hidden rounded-xl border bg-white shadow-[0_20px_55px_rgba(54,42,28,0.14)] ${
                selectionMode ? "border-[#a9663a] ring-3 ring-[#a9663a]/15" : "border-[#d9cfc1]"
              }`}
              style={{ height: "calc(100dvh - 205px)", minHeight: "440px" }}
            >
              <PreviewFrame
                key={previewPath}
                src={previewPath}
                title={`${project.name} 预览`}
                selectionMode={selectionMode}
                onSelectElement={onSelectElement}
                onIssue={onIssue}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#e2d8ca] bg-[#fffdf9] px-4 py-2 text-[10px] text-[#8b8174]">
        <div className="flex min-w-0 items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <Check className="h-3 w-3 text-[#4a8165]" />
            沙盒 iframe，禁止同源访问
          </span>
          <span className="hidden sm:inline">
            {activeDevice.width ? `${activeDevice.width}px` : "自适应宽度"} · {Math.round(zoom * 100)}%
          </span>
        </div>
        {selectedElement ? (
          <div className="flex min-w-0 items-center gap-2">
            <span className="max-w-[260px] truncate font-mono text-[#6f5f4d]" title={selectedElement.selector}>
              {selectedElement.selector || selectedElement.tag}
            </span>
            <button type="button" onClick={onClearSelection} className="text-[#9a5a2d] hover:underline">
              取消选择
            </button>
          </div>
        ) : (
          <span className="inline-flex items-center gap-1.5">
            <Link2 className="h-3 w-3" />
            {project.publishedUrl ? `已发布：${project.publishedUrl}` : "尚未发布到 Vercel"}
          </span>
        )}
      </div>
    </div>
  );
}

function PreviewFrame({
  src,
  title,
  selectionMode,
  onSelectElement,
  onIssue,
}: {
  src: string;
  title: string;
  selectionMode: boolean;
  onSelectElement: (element: SelectedElement) => void;
  onIssue: (issue: PreviewIssue) => void;
}) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data: unknown = event.data;
      if (!data || typeof data !== "object") return;
      const record = data as Record<string, unknown>;
      if (record.source !== "atoms-preview" || typeof record.type !== "string") return;

      if (record.type === "ready") {
        setReady(true);
        setLoaded(true);
        return;
      }
      if (record.type === "runtime-error" || record.type === "console-error") {
        const message = typeof record.message === "string" && record.message.trim() ? record.message.trim().slice(0, 600) : "预览页面出现错误";
        onIssue({
          id: `issue_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          kind: record.type === "runtime-error" ? "runtime" : "console",
          message,
          line: typeof record.line === "number" ? record.line : undefined,
          column: typeof record.column === "number" ? record.column : undefined,
          at: new Date().toISOString(),
        });
        return;
      }
      if (record.type === "element-selected" && record.element && typeof record.element === "object") {
        const raw = record.element as Record<string, unknown>;
        if (typeof raw.tag !== "string") return;
        onSelectElement({
          tag: raw.tag.slice(0, 40),
          id: typeof raw.id === "string" ? raw.id.slice(0, 120) : null,
          classes: Array.isArray(raw.classes) ? raw.classes.filter((item): item is string => typeof item === "string").slice(0, 12) : [],
          text: typeof raw.text === "string" ? raw.text.slice(0, 300) : "",
          selector: typeof raw.selector === "string" ? raw.selector.slice(0, 300) : raw.tag,
        });
      }
    }

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [onIssue, onSelectElement]);

  useEffect(() => {
    if (!ready) return;
    const target = iframeRef.current?.contentWindow;
    if (!target) return;
    target.postMessage({ source: "atoms-host", type: "set-selection-mode", enabled: selectionMode }, "*");
  }, [selectionMode, ready]);

  return (
    <>
      <iframe
        ref={iframeRef}
        src={src}
        title={title}
        sandbox="allow-scripts allow-forms allow-popups allow-modals"
        referrerPolicy="no-referrer"
        onLoad={() => {
          setLoaded(true);
          iframeRef.current?.contentWindow?.postMessage(
            { source: "atoms-host", type: "set-selection-mode", enabled: selectionMode },
            "*",
          );
        }}
        onError={() => setFailed(true)}
        className="h-full w-full border-0 bg-white"
      />
      {!loaded && !failed ? (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#fffdf9] text-xs text-[#83786b]">
          <Loader2 className="h-5 w-5 animate-spin text-[#9b5b2f]" />
          正在载入实时预览…
        </div>
      ) : null}
      {failed ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#fff8f5] px-5 text-center text-xs text-[#9f4034]">
          <CircleAlert className="h-5 w-5" />
          预览加载失败，请检查项目文件或点击刷新重试。
        </div>
      ) : null}
    </>
  );
}
