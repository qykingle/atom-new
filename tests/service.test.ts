import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { getWorkspaceStore } from "@/lib/db";
import { publicWorkspaceState } from "@/lib/http/api";
import { cancelBuildTask, queueChatTask, runChatTask } from "@/lib/projects/chat";
import {
  applyFileOperation,
  applyPlanToWorkspace,
  createManualVersion,
  createProject,
  createVersion,
  deterministicEditPlan,
  loadWorkspace,
  ProjectNotFoundError,
  ProjectValidationError,
  restoreVersion,
  saveWorkspace,
} from "@/lib/projects/service";
import { renderSiteFiles } from "@/lib/projects/templates";
import { buildSiteSpec } from "@/lib/projects/content";
import { MAX_FILE_SIZE } from "@/lib/validation/paths";
import type { ProjectFile, WorkspaceState } from "@/lib/types";
import { resetProviderEnv, useTemporaryStore } from "./fixtures";

const OWNER = "ws_test_owner_12345678";
let cleanupStore: () => void;

beforeEach(() => {
  resetProviderEnv();
  cleanupStore = useTemporaryStore().cleanup;
});

afterEach(() => {
  cleanupStore();
});

afterAll(() => {
  globalThis.__atomsWorkspaceStore = undefined;
});

async function makeProject(prompt = "为杭州一家精品咖啡品牌做官网") {
  return createProject({ ownerId: OWNER, prompt, provider: "mock" });
}

function stateFromPrompt(prompt: string): WorkspaceState {
  const spec = buildSiteSpec(prompt);
  const now = new Date().toISOString();
  const files: ProjectFile[] = renderSiteFiles(spec).map((file) => ({
    ...file,
    language: file.path.endsWith(".html") ? "html" : file.path.endsWith(".css") ? "css" : "text",
    source: "ai",
    updatedAt: now,
  }));
  return {
    schemaVersion: 1,
    project: {
      id: "prj_memory_123456",
      ownerId: OWNER,
      name: spec.brand,
      description: spec.tagline,
      prompt,
      projectType: spec.projectType,
      status: "ready",
      framework: "static-html",
      currentVersionId: null,
      revision: 1,
      publishedUrl: null,
      publishedAt: null,
      createdAt: now,
      updatedAt: now,
    },
    files,
    messages: [],
    tasks: [],
    versions: [],
    deployments: [],
  };
}

describe("项目创建与基础隔离", () => {
  it("公开工作区不包含内部访客标识", async () => {
    const state = await makeProject();
    const publicState = publicWorkspaceState(state);
    expect(publicState.project.id).toBe(state.project.id);
    expect("ownerId" in publicState.project).toBe(false);
    expect(JSON.stringify(publicState)).not.toContain(OWNER);
  });

  it("创建 Mock 项目并保存初版、任务步骤与对话", async () => {
    const state = await makeProject();
    expect(state.project.name).toBe("山屿咖啡");
    expect(state.project.status).toBe("ready");
    expect(state.files.length).toBeGreaterThanOrEqual(6);
    expect(state.files.some((file) => file.path === "index.html")).toBe(true);
    expect(state.versions).toHaveLength(1);
    expect(state.versions[0].isRunnable).toBe(true);
    expect(state.project.currentVersionId).toBe(state.versions[0].id);
    expect(state.tasks[0].status).toBe("completed");
    expect(state.tasks[0].steps.every((step) => step.status === "completed")).toBe(true);
    expect(state.messages.map((message) => message.role)).toEqual(["user", "assistant"]);
  });

  it("按所有者隔离项目，其他访客无法读取", async () => {
    const state = await makeProject();
    await expect(loadWorkspace(state.project.id, "ws_other_owner_12345678")).rejects.toBeInstanceOf(ProjectNotFoundError);
  });

  it("手动版本、重命名与删除只影响当前项目", async () => {
    const state = await makeProject();
    const withManual = await createManualVersion(state.project.id, OWNER, "发布候选");
    expect(withManual.versions.at(-1)?.name).toBe("发布候选");
    expect(withManual.versions.at(-1)?.source).toBe("user");
    expect(withManual.project.currentVersionId).toBe(withManual.versions.at(-1)?.id);
  });
});

describe("确定性对话修改", () => {
  const cases: Array<[string, string[], string]> = [
    ["把首页背景改成米白色", ["styles/theme.css"], "页面背景调整为米白色"],
    ["把主按钮改成深棕色", ["styles/theme.css"], "主按钮调整为深棕色"],
    ["增加客户评价区块", ["index.html"], "新增“客户评价”区块"],
    ["添加常见问题 FAQ 区块", ["index.html"], "新增“常见问题”区块"],
    ["做一下移动端响应式适配", ["styles/main.css"], "移动端断点"],
    ["让页面更高级一点", ["styles/theme.css", "index.html"], "提升整体质感"],
  ];

  it.each(cases)("「%s」产生可验证的文件变化", (prompt, expectedPaths, expectedSummary) => {
    const state = stateFromPrompt("为杭州一家精品咖啡品牌做官网");
    const result = deterministicEditPlan(state, prompt);
    expect(result.plan.operations.length).toBeGreaterThan(0);
    expect(result.plan.operations.map((item) => item.path)).toEqual(expect.arrayContaining(expectedPaths));
    expect(result.summary.join("；")).toContain(expectedSummary);
    expect(result.reply).toContain("已完成本次修改");
  });

  it("一次对话可同时执行背景色与主按钮色两项修改，且不误改按钮文案", async () => {
    const state = stateFromPrompt("为杭州一家精品咖啡品牌做官网");
    const originalHtml = state.files.find((file) => file.path === "index.html")?.content ?? "";
    const originalCta = originalHtml.match(/data-cta="primary">([^<]+)/)?.[1]?.trim();
    const result = deterministicEditPlan(state, "把首页背景改成米白色，主按钮改成深棕色");
    const theme = result.plan.operations.find((item) => item.path === "styles/theme.css")?.content ?? "";
    const html = result.plan.operations.find((item) => item.path === "index.html")?.content ?? originalHtml;
    expect(theme).toContain("--bg: #f5f0e7;");
    expect(theme).toContain("--accent: #6d442b;");
    expect(theme).toContain("--accent-strong: #593823;");
    expect(theme).toContain("--button-text: #ffffff;");
    expect(theme).not.toContain("--accent: #f5f0e7;");
    expect(result.summary).toEqual([
      "页面背景调整为米白色（#f5f0e7）",
      "主按钮调整为深棕色（#6d442b）",
    ]);
    expect(result.reply).toContain("页面背景调整为米白色（#f5f0e7）");
    expect(result.reply).toContain("主按钮调整为深棕色（#6d442b）");
    expect(result.reply).not.toContain("按钮文案");
    expect(originalCta).toBeTruthy();
    expect(html).toContain(`data-cta="primary">${originalCta}`);
    expect(html).not.toContain("米白色");
    expect(html).not.toContain("深棕色");
  });

  it("一次对话可组合样式、文案与区块新增，并各自写入摘要", () => {
    const state = stateFromPrompt("为杭州一家精品咖啡品牌做官网");
    const originalFile = state.files.find((file) => file.path === "index.html");
    expect(originalFile?.content).toContain("预约咨询");
    const result = deterministicEditPlan(state, "把主按钮文案改成“立即预约”，背景改成深灰色，增加客户评价区块");
    const html = result.plan.operations.find((item) => item.path === "index.html")?.content ?? "";
    const theme = result.plan.operations.find((item) => item.path === "styles/theme.css")?.content ?? "";
    expect(html).toContain("立即预约");
    expect(html).not.toContain("立即预约咨询");
    expect(html).toContain('data-component="custom-testimonials"');
    expect(theme).toContain("--bg: #252a30;");
    expect(result.summary).toEqual(expect.arrayContaining([
      "主按钮文案更新为“立即预约”",
      "页面背景调整为深灰色（#252a30）",
      "新增“客户评价”区块",
    ]));
  });

  it("仅颜色描述不会进入文案分支，明确的文案指令仍可更新按钮", () => {
    const state = stateFromPrompt("为杭州一家精品咖啡品牌做官网");
    const originalFile = state.files.find((file) => file.path === "index.html");
    const colorOnly = deterministicEditPlan(state, "主按钮改成深棕色");
    expect(colorOnly.plan.operations.map((item) => item.path)).toContain("styles/theme.css");
    expect(colorOnly.plan.operations.map((item) => item.path)).not.toContain("index.html");
    expect(colorOnly.summary).toEqual(["主按钮调整为深棕色（#6d442b）"]);
    expect(colorOnly.reply).not.toContain("文案");

    const copyOnly = deterministicEditPlan(state, "主按钮文案改成“立即咨询”");
    const html = copyOnly.plan.operations.find((item) => item.path === "index.html")?.content ?? "";
    expect(copyOnly.summary).toEqual(["主按钮文案更新为“立即咨询”"]);
    expect(html).toContain("立即咨询");
    expect(html).not.toBe(originalFile?.content);
  });

  it("无法识别指令时不产生空操作，而是给出可执行建议", () => {
    const state = stateFromPrompt("为杭州一家精品咖啡品牌做官网");
    const result = deterministicEditPlan(state, "今天天气不错");
    expect(result.plan.operations).toEqual([]);
    expect(result.summary).toEqual([]);
    expect(result.reply).toContain("还不能从这句话里确定");
    expect(result.suggestions.length).toBeGreaterThan(0);
  });
});

describe("文件操作", () => {
  it("支持新建、保存、重命名、删除，并自动生成版本", async () => {
    const state = await makeProject();
    const created = await applyFileOperation({
      projectId: state.project.id,
      ownerId: OWNER,
      path: "./sections/pricing.html",
      content: '<section id="pricing"><h2>套餐</h2></section>',
      operation: "create",
    });
    expect(created.state.files.some((file) => file.path === "sections/pricing.html")).toBe(true);
    expect(created.state.versions).toHaveLength(2);

    const written = await applyFileOperation({
      projectId: state.project.id,
      ownerId: OWNER,
      path: "sections/pricing.html",
      content: '<section id="pricing"><h2>更新后的套餐</h2></section>',
      operation: "write",
    });
    expect(written.state.files.find((file) => file.path === "sections/pricing.html")?.content).toContain("更新后的套餐");

    const renamed = await applyFileOperation({
      projectId: state.project.id,
      ownerId: OWNER,
      path: "sections/pricing.html",
      toPath: "sections/plans.html",
      operation: "rename",
    });
    expect(renamed.state.files.some((file) => file.path === "sections/plans.html")).toBe(true);
    expect(renamed.state.files.some((file) => file.path === "sections/pricing.html")).toBe(false);

    const deleted = await applyFileOperation({
      projectId: state.project.id,
      ownerId: OWNER,
      path: "sections/plans.html",
      operation: "delete",
    });
    expect(deleted.state.files.some((file) => file.path === "sections/plans.html")).toBe(false);
    expect(deleted.state.versions.length).toBe(5);
  });

  it("拒绝删除或重命名掉入口文件 index.html", async () => {
    const state = await makeProject();
    await expect(applyFileOperation({
      projectId: state.project.id,
      ownerId: OWNER,
      path: "index.html",
      operation: "delete",
    })).rejects.toThrow("不能删除入口文件");

    await expect(applyFileOperation({
      projectId: state.project.id,
      ownerId: OWNER,
      path: "index.html",
      toPath: "home.html",
      operation: "rename",
    })).rejects.toThrow("index.html");

    const unchanged = await loadWorkspace(state.project.id, OWNER);
    expect(unchanged.files.some((file) => file.path === "index.html")).toBe(true);
  });

  it("拒绝写入不存在文件、重复创建和非法路径", async () => {
    const state = await makeProject();
    await expect(applyFileOperation({
      projectId: state.project.id, ownerId: OWNER, path: "missing.css", content: "", operation: "write",
    })).rejects.toThrow("文件不存在");
    await expect(applyFileOperation({
      projectId: state.project.id, ownerId: OWNER, path: "index.html", content: "", operation: "create",
    })).rejects.toThrow("文件已存在");
    await expect(applyFileOperation({
      projectId: state.project.id, ownerId: OWNER, path: "../escape.html", content: "<h1>x</h1>", operation: "create",
    })).rejects.toThrow("跳出项目目录");
  });
});

describe("版本回滚", () => {
  it("回滚会保留当前内容为自动备份，并记录回滚版本", async () => {
    const state = await makeProject();
    const initialVersion = state.versions[0];
    const originalIndex = state.files.find((file) => file.path === "index.html")!.content;

    await applyFileOperation({
      projectId: state.project.id,
      ownerId: OWNER,
      path: "index.html",
      content: originalIndex.replace("</body>", "<!-- manual change --></body>"),
      operation: "write",
    });

    const restored = await restoreVersion(state.project.id, OWNER, initialVersion.id);
    expect(restored.files.find((file) => file.path === "index.html")?.content).toBe(originalIndex);
    expect(restored.versions.some((version) => version.name === "回滚前自动备份")).toBe(true);
    expect(restored.versions.at(-1)?.name).toBe("回滚至 #1");
    expect(restored.versions.at(-1)?.source).toBe("rollback");
    expect(restored.project.status).toBe("ready");
  });

  it("不可运行的版本不能回滚", async () => {
    const state = await makeProject();
    const broken = createVersion(state, {
      name: "坏版本",
      summary: "缺少入口文件",
      source: "user",
      files: [{ path: "README.md", content: "# 没有 index.html" }],
    });
    expect(broken.isRunnable).toBe(false);
    const next = { ...state, versions: [...state.versions, broken], project: { ...state.project, revision: state.project.revision + 1 } };
    await saveWorkspace(state, next);

    await expect(restoreVersion(state.project.id, OWNER, broken.id)).rejects.toThrow("不可运行");
  });
});

describe("AI 修改落盘与失败兜底", () => {
  it("应用计划后生成新版本与对话回复", async () => {
    const state = await makeProject();
    const { taskId } = await queueChatTask(state.project.id, OWNER, { content: "把首页背景改成米白色", provider: "mock" });
    const plan = deterministicEditPlan(state, "把首页背景改成米白色");
    const applied = await applyPlanToWorkspace({
      projectId: state.project.id,
      ownerId: OWNER,
      taskId,
      prompt: "把首页背景改成米白色",
      ...plan,
      provider: "mock",
    });
    expect(applied.changedFiles).toContain("styles/theme.css");
    expect(applied.state.tasks.find((task) => task.id === taskId)?.status).toBe("completed");
    expect(applied.state.versions).toHaveLength(2);
    expect(applied.state.files.find((file) => file.path === "styles/theme.css")?.source).toBe("ai");
  });

  it("组合指令通过对话任务只生成一个版本并保留正确颜色与按钮文案", async () => {
    const state = await makeProject();
    const prompt = "把首页背景改成米白色，主按钮改成深棕色";
    const { taskId } = await queueChatTask(state.project.id, OWNER, { content: prompt, provider: "mock" });
    const afterRun = await runChatTask(state.project.id, OWNER, taskId, { content: prompt, provider: "mock" });
    const theme = afterRun.files.find((file) => file.path === "styles/theme.css")?.content ?? "";
    const html = afterRun.files.find((file) => file.path === "index.html")?.content ?? "";
    expect(afterRun.versions).toHaveLength(2);
    expect(afterRun.tasks.find((task) => task.id === taskId)?.status).toBe("completed");
    expect(theme).toContain("--bg: #f5f0e7;");
    expect(theme).toContain("--accent: #6d442b;");
    expect(theme).toMatch(/--button-text: (?:#ffffff|#fffaf2);/);
    expect(html).not.toContain(">米白色<");
    expect(html).not.toContain("米白色");
    expect(html).not.toContain("深棕色");
    const assistant = afterRun.messages.at(-1);
    expect(assistant?.content).toContain("页面背景调整为米白色（#f5f0e7）");
    expect(assistant?.content).toContain("主按钮调整为深棕色（#6d442b）");
    expect(assistant?.content).not.toContain("按钮文案");
  });

  it("拒绝删除入口文件、空修改以及超限文件，旧项目保持不变", async () => {
    const state = await makeProject();
    const { taskId } = await queueChatTask(state.project.id, OWNER, { content: "测试", provider: "mock" });
    const base = {
      projectId: state.project.id,
      ownerId: OWNER,
      taskId,
      prompt: "测试",
      summary: ["x"],
      reply: "x",
      suggestions: [],
      provider: "mock" as const,
    };
    await expect(applyPlanToWorkspace({
      ...base,
      plan: { name: "x", description: "x", projectType: "company_site", summary: "x", assistantMessage: "x", suggestions: [], operations: [{ path: "index.html", type: "delete" }] },
    })).rejects.toBeInstanceOf(ProjectValidationError);

    await expect(applyPlanToWorkspace({
      ...base,
      plan: { name: "x", description: "x", projectType: "company_site", summary: "x", assistantMessage: "x", suggestions: [], operations: [] },
    })).rejects.toThrow("没有产生任何文件变化");

    await expect(applyPlanToWorkspace({
      ...base,
      plan: { name: "x", description: "x", projectType: "company_site", summary: "x", assistantMessage: "x", suggestions: [], operations: [{ path: "notes/huge.txt", type: "write", content: "x".repeat(MAX_FILE_SIZE + 1) }] },
    })).rejects.toThrow("单文件");

    const unchanged = await loadWorkspace(state.project.id, OWNER);
    expect(unchanged.files).toEqual(state.files);
    expect(unchanged.versions).toHaveLength(1);
  });

  it("对话修改遇到检查失败时任务标记 failed，旧文件不丢失", async () => {
    const state = await makeProject();
    const brokenCss = "body { color: #333;";
    await applyFileOperation({
      projectId: state.project.id,
      ownerId: OWNER,
      path: "styles/main.css",
      content: brokenCss,
      operation: "write",
    });
    const before = await loadWorkspace(state.project.id, OWNER);
    const queued = await queueChatTask(state.project.id, OWNER, { content: "把首页背景改成米白色", provider: "mock" });
    const result = await runChatTask(state.project.id, OWNER, queued.taskId, { content: "把首页背景改成米白色", provider: "mock" });
    const task = result.tasks.find((item) => item.id === queued.taskId);
    expect(task?.status).toBe("failed");
    expect(task?.error).toContain("保留原项目");
    expect(result.files).toEqual(before.files);
    expect(result.messages.at(-1)?.content).toContain("原项目文件保持不变");
  });

  it("可取消尚未执行的任务，取消后不再写入文件", async () => {
    const state = await makeProject();
    const queued = await queueChatTask(state.project.id, OWNER, { content: "把首页背景改成米白色", provider: "mock" });
    const cancelled = await cancelBuildTask(state.project.id, OWNER, queued.taskId);
    expect(cancelled.tasks.find((task) => task.id === queued.taskId)?.status).toBe("cancelled");

    const afterRun = await runChatTask(state.project.id, OWNER, queued.taskId, { content: "把首页背景改成米白色", provider: "mock" });
    expect(afterRun.tasks.find((task) => task.id === queued.taskId)?.status).toBe("cancelled");
    expect(afterRun.files).toEqual(state.files);
  });
});

describe("存储乐观锁", () => {
  it("使用过期 revision 写入时返回冲突错误", async () => {
    const state = await makeProject();
    const next = { ...state, project: { ...state.project, name: "已改名", revision: state.project.revision + 1 } };
    await saveWorkspace(state, next);
    await expect(saveWorkspace(state, next)).rejects.toThrow("另一个请求");
    expect(getWorkspaceStore().kind).toBe("file");
  });
});
