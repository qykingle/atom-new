// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Project } from "@/lib/types";

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={typeof href === "string" ? href : "#"} {...props}>{children}</a>
  ),
}));

import { WorkspaceHeader } from "@/components/workspace/WorkspaceHeader";

const project: Project = {
  id: "prj_test_workspace_header",
  ownerId: "ws_owner",
  name: "测试项目",
  description: "",
  prompt: "做一个活动页",
  projectType: "landing_page",
  status: "draft",
  framework: "react-vite-mantine",
  generationMode: "freeform",
  creativeKind: "website",
  currentVersionId: null,
  revision: 1,
  publishedUrl: null,
  publishedAt: null,
  createdAt: "2026-12-25T00:00:00.000Z",
  updatedAt: "2026-12-25T00:00:00.000Z",
};

function renderHeader(previewReady: boolean) {
  return render(
    <WorkspaceHeader
      project={project}
      mode="preview"
      previewReady={previewReady}
      saveState="saved"
      onModeChange={() => {}}
      onRename={async () => {}}
      onRefreshPreview={() => {}}
    />,
  );
}

afterEach(cleanup);

describe("WorkspaceHeader 预览状态", () => {
  it("没有可预览版本时禁用刷新、导出、新窗口和发布入口", () => {
    renderHeader(false);
    expect(screen.getByRole("button", { name: "刷新预览" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "导出项目 ZIP" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "新窗口" })).toHaveProperty("disabled", true);
    expect(screen.getAllByRole("button", { name: "发布" }).every((button) => (button as HTMLButtonElement).disabled)).toBe(true);
    expect(screen.queryByRole("link", { name: "导出项目 ZIP" })).toBeNull();
    // 模型设置仍然可用，否则没有可预览版本时无法配置模型。
    expect(screen.getByRole("link", { name: "模型设置" })).toBeTruthy();
  });

  it("有可预览版本时恢复所有操作", () => {
    renderHeader(true);
    expect(screen.getByRole("button", { name: "刷新预览" })).toHaveProperty("disabled", false);
    expect(screen.getByRole("link", { name: "导出项目 ZIP" }).getAttribute("href")).toContain("/download");
    expect(screen.getByRole("link", { name: "新窗口" }).getAttribute("href")).toContain("/preview");
    expect(screen.getAllByRole("button", { name: "发布" }).every((button) => !(button as HTMLButtonElement).disabled)).toBe(true);
  });
});
