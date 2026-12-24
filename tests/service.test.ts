import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { getWorkspaceStore } from "@/lib/db";
import { publicWorkspaceState } from "@/lib/http/api";
import { cancelBuildTask, queueChatTask, runChatTask } from "@/lib/projects/chat";
import {
  applyFileOperation,
  applyPlanToWorkspace,
  createManualVersion,
  createVersion,
  loadWorkspace,
  markTaskFailed,
  ProjectNotFoundError,
  ProjectValidationError,
  renameProject,
  restoreVersion,
  saveWorkspace,
} from "@/lib/projects/service";
import { MAX_FILE_SIZE } from "@/lib/validation/paths";
import { resetProviderEnv, seedTestProject, useTemporaryStore } from "./fixtures";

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

async function makeProject() {
  return seedTestProject(OWNER);
}

describe("项目创建与基础隔离", () => {
  it("公开工作区不包含内部访客标识", async () => {
    const state = await makeProject();
    const publicState = publicWorkspaceState(state);
    expect(publicState.project.id).toBe(state.project.id);
    expect("ownerId" in publicState.project).toBe(false);
    expect(JSON.stringify(publicState)).not.toContain(OWNER);
  });

  it("创建项目并保存初版、任务步骤与对话", async () => {
    const state = await makeProject();
    expect(state.project.name).toBe("山屿咖啡");
    expect(state.project.status).toBe("ready");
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

  it("手动版本与重命名只影响当前项目", async () => {
    const state = await makeProject();
    const withManual = await createManualVersion(state.project.id, OWNER, "发布候选");
    expect(withManual.versions.at(-1)?.name).toBe("发布候选");
    expect(withManual.versions.at(-1)?.source).toBe("user");
    expect(withManual.project.currentVersionId).toBe(withManual.versions.at(-1)?.id);
    const renamed = await renameProject(state.project.id, OWNER, { name: "山屿咖啡新名" });
    expect(renamed.project.name).toBe("山屿咖啡新名");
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

describe("AI 修改计划落盘", () => {
  it("没有配置模型时不能排入修改任务", async () => {
    const state = await makeProject();
    await expect(queueChatTask(state.project.id, OWNER, { content: "把标题改一下" })).rejects.toThrow("尚未配置模型");
  });

  it("应用模型计划后生成新版本与对话回复", async () => {
    process.env.OPENAI_API_KEY = "test-openai-key";
    const state = await makeProject();
    const { taskId } = await queueChatTask(state.project.id, OWNER, { content: "在首页增加注释" });
    const index = state.files.find((file) => file.path === "index.html")!.content;
    const applied = await applyPlanToWorkspace({
      projectId: state.project.id,
      ownerId: OWNER,
      taskId,
      prompt: "在首页增加注释",
      plan: {
        name: state.project.name,
        description: state.project.description,
        projectType: "company_site",
        summary: "在首页底部加入注释",
        assistantMessage: "已更新首页。",
        suggestions: ["继续调整按钮颜色"],
        operations: [{ path: "index.html", type: "write", content: index.replace("</body>", "<!-- ai change --></body>") }],
      },
      summary: ["在首页底部加入注释"],
      reply: "已更新首页。",
      suggestions: ["继续调整按钮颜色"],
      provider: "openai",
    });
    expect(applied.changedFiles).toContain("index.html");
    expect(applied.state.tasks.find((task) => task.id === taskId)?.status).toBe("completed");
    expect(applied.state.versions).toHaveLength(2);
    expect(applied.state.files.find((file) => file.path === "index.html")?.source).toBe("ai");
  });

  it("拒绝删除入口文件、空修改以及超限文件，旧项目保持不变", async () => {
    process.env.OPENAI_API_KEY = "test-openai-key";
    const state = await makeProject();
    const { taskId } = await queueChatTask(state.project.id, OWNER, { content: "测试" });
    const base = {
      projectId: state.project.id,
      ownerId: OWNER,
      taskId,
      prompt: "测试",
      summary: ["x"],
      reply: "x",
      suggestions: [],
      provider: "openai" as const,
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

  it("任务失败时会记录错误信息并保留原文件", async () => {
    process.env.OPENAI_API_KEY = "test-openai-key";
    const state = await makeProject();
    const queued = await queueChatTask(state.project.id, OWNER, { content: "测试失败路径" });
    const failed = await markTaskFailed({
      projectId: state.project.id,
      ownerId: OWNER,
      taskId: queued.taskId,
      message: "模型修改失败",
    });
    expect(failed.tasks.find((task) => task.id === queued.taskId)?.status).toBe("failed");
    expect(failed.messages.at(-1)?.content).toContain("原项目文件保持不变");
    expect(failed.files).toEqual(state.files);
  });

  it("可取消尚未执行的任务，取消后不再调用模型", async () => {
    process.env.OPENAI_API_KEY = "test-openai-key";
    const state = await makeProject();
    const queued = await queueChatTask(state.project.id, OWNER, { content: "把首页背景改成米白色" });
    const cancelled = await cancelBuildTask(state.project.id, OWNER, queued.taskId);
    expect(cancelled.tasks.find((task) => task.id === queued.taskId)?.status).toBe("cancelled");

    const afterRun = await runChatTask(state.project.id, OWNER, queued.taskId, { content: "把首页背景改成米白色" });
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
