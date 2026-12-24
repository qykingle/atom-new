import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderSiteFiles, renderFreeformScaffold } from "@/lib/projects/templates";
import { makeSiteSpec, resetProviderEnv, useTemporaryStore } from "./fixtures";

const { generateSiteMock, generateFreeformMock, analyzeRequirementsMock } = vi.hoisted(() => ({
  generateSiteMock: vi.fn(),
  generateFreeformMock: vi.fn(),
  analyzeRequirementsMock: vi.fn(),
}));

vi.mock("@/lib/ai/build-site", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/ai/build-site")>();
  return { ...actual, generateSite: generateSiteMock };
});

vi.mock("@/lib/ai/freeform", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/ai/freeform")>();
  return { ...actual, generateFreeformSite: generateFreeformMock };
});

vi.mock("@/lib/ai/requirement-analysis", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/ai/requirement-analysis")>();
  return { ...actual, analyzeGenerationRequirements: analyzeRequirementsMock };
});

import { createDraftProject, retryProjectGeneration, runProjectGeneration } from "@/lib/projects/generation";
import { cancelBuildTask } from "@/lib/projects/chat";
import { loadWorkspace, updateTaskProgress } from "@/lib/projects/service";
import { ModelRequestError } from "@/lib/ai/provider";

const OWNER = "ws_generation_owner_123456";
let cleanupStore: () => void;

function generatedSite(name = "山屿咖啡") {
  const spec = makeSiteSpec({ brand: name });
  return {
    spec,
    files: renderSiteFiles(spec),
    provider: "openai" as const,
    projectName: name,
    summary: ["生成首页", "生成样式"],
    assistantMessage: `已完成「${name}」首版。`,
    suggestions: ["调整主色"],
    reasoning: "先读需求，再规划页面结构。",
  };
}

beforeEach(() => {
  cleanupStore = useTemporaryStore().cleanup;
  resetProviderEnv();
  process.env.OPENAI_API_KEY = "test-openai-key";
  generateSiteMock.mockReset();
  generateSiteMock.mockResolvedValue(generatedSite());
  generateFreeformMock.mockReset();
  analyzeRequirementsMock.mockReset();
  analyzeRequirementsMock.mockResolvedValue({
    problem: "根据用户需求设计一个明确的页面",
    requirements: ["梳理页面结构和核心内容", "实现主要交互", "适配移动端显示"],
    recommendedMode: "template",
    projectType: "company_site",
    creativeKind: "website",
    designNotes: "",
  });
});

afterEach(() => {
  cleanupStore();
  resetProviderEnv();
});

describe("异步项目生成", () => {
  it("先创建草稿并立即返回，尚未创建版本或文件", async () => {
    const state = await createDraftProject({ ownerId: OWNER, prompt: "为杭州一家精品咖啡品牌做官网" });
    expect(state.project.status).toBe("draft");
    expect(state.files).toEqual([]);
    expect(state.versions).toEqual([]);
    expect(state.messages).toHaveLength(1);
    expect(state.messages[0].role).toBe("user");
    expect(state.messages[0].content).toBe("为杭州一家精品咖啡品牌做官网");
    expect(state.tasks).toHaveLength(1);
    expect(state.tasks[0].status).toBe("analyzing");
    expect(generateSiteMock).not.toHaveBeenCalled();
  });

  it("用户选择了网页幻灯片类型时，即使提示词没写幻灯片也走 freeform", async () => {
    const state = await createDraftProject({
      ownerId: OWNER,
      prompt: "做一套产品发布会的页面",
      creativeKind: "slides",
    });
    expect(state.project.generationMode).toBe("freeform");
    expect(state.project.creativeKind).toBe("slides");
    expect(state.project.projectType).toBe("web_app");
  });

  it("后台生成成功后写入文件、版本、消息并完成任务", async () => {
    const state = await createDraftProject({ ownerId: OWNER, prompt: "为杭州一家精品咖啡品牌做官网" });
    const final = await runProjectGeneration({
      projectId: state.project.id,
      ownerId: OWNER,
      taskId: state.tasks[0].id,
      prompt: "为杭州一家精品咖啡品牌做官网",
    });
    expect(generateSiteMock).toHaveBeenCalledTimes(1);
    expect(final.project.status).toBe("ready");
    expect(final.files.some((file) => file.path === "index.html")).toBe(true);
    expect(final.versions).toHaveLength(1);
    expect(final.versions[0].isRunnable).toBe(true);
    expect(final.project.currentVersionId).toBe(final.versions[0].id);
    expect(final.tasks[0].status).toBe("completed");
    expect(final.tasks[0].steps.every((step) => step.status === "completed")).toBe(true);
    expect(final.tasks[0].reasoning).toBe("先读需求，再规划页面结构。");
    expect(final.messages.map((message) => message.role)).toEqual(["user", "assistant"]);
  });

  it("明确要求网页游戏时走自由生成，不调用固定模板", async () => {
    const scaffold = renderFreeformScaffold({ name: "贪吃蛇", prompt: "做一个贪吃蛇网页游戏，有计分和重开", kind: "game" });
    const files = scaffold.map((file) =>
      file.path === "src/App.tsx"
        ? { ...file, content: "export default function App() { return <main><h1>贪吃蛇</h1><p>方向键控制</p></main>; }" }
        : file,
    );
    generateFreeformMock.mockResolvedValue({
      files,
      provider: "openai",
      summary: ["生成贪吃蛇游戏页面"],
      assistantMessage: "已生成一个可玩的贪吃蛇网页游戏。",
      suggestions: ["加一个难度选择"],
      description: "贪吃蛇网页游戏",
      reasoning: null,
    });
    const state = await createDraftProject({ ownerId: OWNER, prompt: "做一个贪吃蛇网页游戏，有计分和重开" });
    expect(state.project.generationMode).toBe("freeform");
    expect(state.project.creativeKind).toBe("game");
    expect(state.project.projectType).toBe("web_app");
    const final = await runProjectGeneration({
      projectId: state.project.id,
      ownerId: OWNER,
      taskId: state.tasks[0].id,
      prompt: "做一个贪吃蛇网页游戏，有计分和重开",
    });
    expect(generateSiteMock).not.toHaveBeenCalled();
    expect(generateFreeformMock).toHaveBeenCalledTimes(1);
    expect(final.project.status).toBe("ready");
    expect(final.project.generationMode).toBe("freeform");
    expect(final.project.creativeKind).toBe("game");
    expect(final.project.projectType).toBe("web_app");
    expect(final.versions).toHaveLength(1);
    expect(final.versions[0].isRunnable).toBe(true);
    expect(final.tasks[0].status).toBe("completed");
    expect(final.messages.at(-1)?.metadata.verification).toContain("自由生成");
    expect(final.files.some((file) => file.path === "src/App.tsx")).toBe(true);
  });

  it("自由生成的思考按换模型和修复轮次保留为历史", async () => {
    const scaffold = renderFreeformScaffold({ name: "贪吃蛇", prompt: "做一个贪吃蛇网页游戏", kind: "game" });
    generateFreeformMock.mockImplementation(async (input: { onReasoning?: (update: { text: string; startNew?: boolean; label?: string }) => void | Promise<void> }) => {
      await input.onReasoning?.({ text: "", startNew: true, label: "我的模型 · deepseek-flash" });
      await input.onReasoning?.({ text: "第一轮思考" });
      await input.onReasoning?.({ text: "", startNew: true, label: "自动修复 · 第 1/3 次" });
      await input.onReasoning?.({ text: "第二轮思考" });
      return {
        files: scaffold,
        provider: "openai",
        summary: ["生成贪吃蛇游戏页面"],
        assistantMessage: "已生成。",
        suggestions: [],
        description: "贪吃蛇网页游戏",
        reasoning: null,
      };
    });
    const state = await createDraftProject({ ownerId: OWNER, prompt: "做一个贪吃蛇网页游戏，有计分和重开" });
    const final = await runProjectGeneration({
      projectId: state.project.id,
      ownerId: OWNER,
      taskId: state.tasks[0].id,
      prompt: "做一个贪吃蛇网页游戏，有计分和重开",
    });
    const task = final.tasks[0];
    expect(task.reasoning).toBe("第二轮思考");
    expect(task.reasoningLabel).toBe("自动修复 · 第 1/3 次");
    expect(task.reasoningHistory).toEqual([{ label: "我的模型 · deepseek-flash", text: "第一轮思考" }]);
  });

  it("AI 需求分析可以推翻模板路由，并把具体需求带进自由生成", async () => {
    analyzeRequirementsMock.mockResolvedValueOnce({
      problem: "做一个以搜索框为核心的类百度搜索首页",
      requirements: ["居中搜索框与搜索按钮", "搜索频道切换", "热搜榜和快捷入口"],
      recommendedMode: "freeform",
      projectType: "web_app",
      creativeKind: "app",
      designNotes: "清爽、可信的搜索工具风格",
    });
    const scaffold = renderFreeformScaffold({ name: "搜索首页", prompt: "搜索首页", kind: "app" });
    generateFreeformMock.mockResolvedValue({
      files: scaffold,
      provider: "openai",
      summary: ["生成搜索首页"],
      assistantMessage: "已生成搜索首页。",
      suggestions: ["加一个搜索历史"],
      description: "搜索首页",
      reasoning: null,
    });
    const state = await createDraftProject({ ownerId: OWNER, prompt: "为杭州一家精品咖啡品牌做官网" });
    expect(state.project.generationMode).toBe("template");
    const final = await runProjectGeneration({
      projectId: state.project.id,
      ownerId: OWNER,
      taskId: state.tasks[0].id,
      prompt: state.project.prompt,
    });
    expect(generateSiteMock).not.toHaveBeenCalled();
    expect(generateFreeformMock).toHaveBeenCalledTimes(1);
    const request = generateFreeformMock.mock.calls[0][0] as { kind: string; prompt: string };
    expect(request.kind).toBe("app");
    expect(request.prompt).toContain("居中搜索框与搜索按钮");
    expect(final.tasks[0].requirements).toEqual(["居中搜索框与搜索按钮", "搜索频道切换", "热搜榜和快捷入口"]);
    expect(final.tasks[0].problemSummary).toContain("搜索首页");
    expect(final.project.generationMode).toBe("freeform");
    expect(final.project.creativeKind).toBe("app");
  });

  it("需求分析与代码生成分成两个独立阶段，重试直接复用已保存的需求", async () => {
    analyzeRequirementsMock.mockResolvedValueOnce({
      problem: "做一个可以计分和重开的贪吃蛇网页游戏",
      requirements: ["方向键控制贪吃蛇移动", "吃到食物后计分", "撞到边界或自己后结束并重开"],
      recommendedMode: "freeform",
      projectType: "web_app",
      creativeKind: "game",
      designNotes: "",
    });
    const prompt = "做一个贪吃蛇网页游戏，有方向键和计分";
    const state = await createDraftProject({ ownerId: OWNER, prompt });
    const first = await runProjectGeneration({
      projectId: state.project.id,
      ownerId: OWNER,
      taskId: state.tasks[0].id,
      prompt,
      phase: "requirements",
    });
    expect(analyzeRequirementsMock).toHaveBeenCalledTimes(1);
    expect(generateFreeformMock).not.toHaveBeenCalled();
    expect(first.tasks[0].awaitingStage).toBe("generate");
    expect(first.tasks[0].requirements).toHaveLength(3);

    // 模拟 /advance：清除等待标记后，用新的函数调用进入 body 阶段。
    const cleared = await updateTaskProgress(state.project.id, OWNER, state.tasks[0].id, (task) => ({
      ...task,
      awaitingStage: null,
    }));
    expect(cleared.tasks[0].awaitingStage).toBeNull();
    generateFreeformMock.mockRejectedValueOnce(
      new ModelRequestError("No object generated: could not parse the response."),
    );
    const failed = await runProjectGeneration({
      projectId: state.project.id,
      ownerId: OWNER,
      taskId: state.tasks[0].id,
      prompt,
      phase: "body",
    });
    expect(failed.tasks[0].status).toBe("failed");
    expect(analyzeRequirementsMock).toHaveBeenCalledTimes(1);

    const retry = await retryProjectGeneration({ projectId: state.project.id, ownerId: OWNER });
    expect(retry.state.tasks[0].requirements).toEqual(first.tasks[0].requirements);
    expect(retry.state.tasks[0].problemSummary).toBe(first.tasks[0].problemSummary);

    const scaffold = renderFreeformScaffold({ name: "贪吃蛇", prompt, kind: "game" });
    generateFreeformMock.mockResolvedValueOnce({
      files: scaffold,
      provider: "openai",
      summary: ["生成贪吃蛇游戏页面"],
      assistantMessage: "已生成。",
      suggestions: [],
      description: "贪吃蛇网页游戏",
      reasoning: null,
    });
    const final = await runProjectGeneration({
      projectId: state.project.id,
      ownerId: OWNER,
      taskId: retry.taskId,
      prompt,
      phase: "body",
    });
    expect(analyzeRequirementsMock).toHaveBeenCalledTimes(1);
    expect(final.tasks.find((task) => task.id === retry.taskId)?.status).toBe("completed");
    expect(final.project.status).toBe("ready");
  });

  it("自由网站生成失败时，原本可走模板的活动页自动用活动页模板保底", async () => {
    analyzeRequirementsMock.mockResolvedValueOnce({
      problem: "独立书店要做一场读书会，需要活动流程、嘉宾和报名入口",
      requirements: ["展示活动流程", "展示分享嘉宾", "提供报名表单"],
      recommendedMode: "freeform",
      projectType: "web_app",
      creativeKind: "website",
      designNotes: "",
    });
    generateFreeformMock.mockRejectedValueOnce(
      new ModelRequestError("No object generated: could not parse the response."),
    );
    const prompt = "给独立书店做读书会活动页，包含活动流程、嘉宾和报名";
    const state = await createDraftProject({ ownerId: OWNER, prompt });
    expect(state.project.generationMode).toBe("template");

    const fallbackSite = generatedSite("山屿咖啡");
    fallbackSite.spec = { ...fallbackSite.spec, projectType: "landing_page" };
    fallbackSite.files = renderSiteFiles(fallbackSite.spec);
    generateSiteMock.mockResolvedValueOnce(fallbackSite);

    const final = await runProjectGeneration({
      projectId: state.project.id,
      ownerId: OWNER,
      taskId: state.tasks[0].id,
      prompt,
    });

    expect(generateFreeformMock).toHaveBeenCalledTimes(1);
    expect(generateSiteMock).toHaveBeenCalledTimes(1);
    expect(generateSiteMock.mock.calls[0][0]).toMatchObject({ projectType: "landing_page" });
    expect(final.project.status).toBe("ready");
    expect(final.project.generationMode).toBe("template");
    expect(final.project.projectType).toBe("landing_page");
    expect(final.tasks[0].status).toBe("completed");
    expect(final.tasks[0].steps.every((step) => step.status === "completed")).toBe(true);
    expect(final.tasks[0].resultSummary?.[0]).toContain("活动页模板保底");
  });

  it("用户停止后后台不再调用模型，也不会写入文件", async () => {
    const state = await createDraftProject({ ownerId: OWNER, prompt: "为杭州一家精品咖啡品牌做官网" });
    const cancelled = await cancelBuildTask(state.project.id, OWNER, state.tasks[0].id);
    expect(cancelled.tasks[0].status).toBe("cancelled");

    const afterRun = await runProjectGeneration({
      projectId: state.project.id,
      ownerId: OWNER,
      taskId: state.tasks[0].id,
      prompt: "为杭州一家精品咖啡品牌做官网",
    });
    expect(generateSiteMock).not.toHaveBeenCalled();
    expect(afterRun.tasks[0].status).toBe("cancelled");
    expect(afterRun.files).toEqual([]);
    expect(afterRun.versions).toEqual([]);
  });

  it("模型失败时任务转为 failed，项目保留为可重开的草稿", async () => {
    generateSiteMock.mockRejectedValueOnce(new ModelRequestError("upstream unavailable", { reasoning: "先确认社区咖啡店的目标。" }));
    const state = await createDraftProject({ ownerId: OWNER, prompt: "为杭州一家精品咖啡品牌做官网" });
    const failed = await runProjectGeneration({
      projectId: state.project.id,
      ownerId: OWNER,
      taskId: state.tasks[0].id,
      prompt: "为杭州一家精品咖啡品牌做官网",
    });
    expect(failed.tasks[0].status).toBe("failed");
    expect(failed.tasks[0].error).toContain("upstream unavailable");
    expect(failed.tasks[0].reasoning).toBe("先确认社区咖啡店的目标。");
    expect(failed.project.status).toBe("error");
    expect(failed.files).toEqual([]);
    expect(failed.versions).toEqual([]);
    const reloaded = await loadWorkspace(state.project.id, OWNER);
    expect(reloaded.tasks[0].status).toBe("failed");
  });

  it("没有模型配置时不会创建无法进行的草稿", async () => {
    resetProviderEnv();
    await expect(createDraftProject({ ownerId: OWNER, prompt: "为杭州一家精品咖啡品牌做官网" })).rejects.toThrow("尚未配置模型");
  });

  it("失败后可以在同一草稿重新生成，不重复添加用户消息", async () => {
    generateSiteMock.mockRejectedValueOnce(new Error("upstream unavailable"));
    const state = await createDraftProject({ ownerId: OWNER, prompt: "为杭州一家精品咖啡品牌做官网" });
    const failed = await runProjectGeneration({
      projectId: state.project.id,
      ownerId: OWNER,
      taskId: state.tasks[0].id,
      prompt: "为杭州一家精品咖啡品牌做官网",
    });
    expect(failed.tasks[0].status).toBe("failed");

    const retried = await retryProjectGeneration({ projectId: state.project.id, ownerId: OWNER });
    expect(retried.state.tasks).toHaveLength(2);
    expect(retried.state.tasks[0].id).toBe(retried.taskId);
    expect(retried.state.tasks[0].status).toBe("analyzing");
    expect(retried.state.project.status).toBe("draft");
    expect(retried.state.messages).toHaveLength(1);

    const final = await runProjectGeneration({
      projectId: state.project.id,
      ownerId: OWNER,
      taskId: retried.taskId,
      prompt: state.project.prompt,
    });
    expect(final.tasks.find((task) => task.id === retried.taskId)?.status).toBe("completed");
    expect(final.messages.map((message) => message.role)).toEqual(["user", "assistant"]);
    expect(final.versions).toHaveLength(1);
  });
});
