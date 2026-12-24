"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, FileCode2, Folder, FolderOpen } from "lucide-react";
import type { ProjectFile } from "@/lib/types";
import { buildFileTree, type FileTreeItem } from "@/lib/projects/file-tree";

interface FileTreeProps {
  files: ProjectFile[];
  selectedPath: string;
  dirty: boolean;
  onSelect: (path: string) => void;
}

export function FileTree({ files, selectedPath, dirty, onSelect }: FileTreeProps) {
  const tree = useMemo(() => buildFileTree(files.map((file) => file.path)), [files]);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  function toggleFolder(path: string) {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  function renderItems(items: FileTreeItem[], depth: number) {
    return items.map((item) => {
      const paddingLeft = 10 + depth * 13;
      if (item.type === "folder") {
        const isOpen = !collapsed.has(item.path);
        const containsSelected = selectedPath.startsWith(`${item.path}/`);
        return (
          <div key={item.path}>
            <button
              type="button"
              onClick={() => toggleFolder(item.path)}
              aria-expanded={isOpen}
              className={`flex w-full items-center gap-1 border-b border-[#ece5da] py-2 pr-2 text-left font-mono text-[11px] transition hover:bg-[#fbf8f2] ${
                containsSelected ? "text-[#674d38]" : "text-[#665c50]"
              }`}
              style={{ paddingLeft }}
              title={item.path}
            >
              {isOpen ? (
                <ChevronDown className="h-3 w-3 shrink-0 text-[#998d7d]" />
              ) : (
                <ChevronRight className="h-3 w-3 shrink-0 text-[#998d7d]" />
              )}
              {isOpen ? (
                <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#a07c5a]" />
              ) : (
                <Folder className="h-3.5 w-3.5 shrink-0 text-[#a07c5a]" />
              )}
              <span className="truncate">{item.name}</span>
            </button>
            {isOpen && item.children?.length ? renderItems(item.children, depth + 1) : null}
          </div>
        );
      }
      const active = item.path === selectedPath;
      return (
        <button
          key={item.path}
          type="button"
          onClick={() => onSelect(item.path)}
          className={`flex w-full items-center gap-2 border-b border-[#ece5da] py-2 pr-2 text-left font-mono text-[11px] transition ${
            active ? "bg-[#fffdf9] text-[#8b4e27] shadow-[inset_3px_0_0_#9b5b2f]" : "text-[#665c50] hover:bg-[#fbf8f2] hover:text-[#3d342c]"
          }`}
          style={{ paddingLeft }}
          title={item.path}
        >
          <FileCode2 className="h-3.5 w-3.5 shrink-0 opacity-75" />
          <span className="truncate">{item.name}</span>
          {active && dirty ? <span className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-[#b06a34]" /> : null}
        </button>
      );
    });
  }

  return <div>{renderItems(tree, 0)}</div>;
}
