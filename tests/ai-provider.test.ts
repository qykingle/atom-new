import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NoObjectGeneratedError } from "ai";
import { runStaticChecks } from "@/lib/projects/runtime-check";
import { renderSiteFiles } from "@/lib/projects/templates";
import type { ProjectFile } from "@/lib/types";
import { makeSiteDraft, makeSiteSpec, resetProviderEnv, useTemporaryStore } from "./fixtures";

const { generateTextMock, streamTextMock } = vi.hoisted(() => ({ generateTextMock: vi.fn(), streamTextMock: vi.fn() }));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ai")>();
  return { ...actual, generateText: generateTextMock, streamText: streamTextMock };
});

import { editSiteWithModel } from "@/lib/ai/edit-site";
import { generateSite } from "@/lib/ai/build-site";
import { generateFreeformSite } from "@/lib/ai/freeform";
import { siteDraftSchema } from "@/lib/ai/site-plan";
import { MODEL_SUGGESTIONS } from "@/lib/ai/model-catalog";
import { getFreeModelStatus } from "@/lib/ai/free-models";
import { ModelNotConfiguredError, ModelRequestError, providerStatus, resolveModelAttempts, resolveProvider } from "@/lib/ai/provider";
import { clearStoredModelSettings, getModelSettingsView, saveModelSettings } from "@/lib/ai/model-settings";

let cleanupStore: () => void;

beforeEach(() => {
  resetProviderEnv();
  cleanupStore = useTemporaryStore().cleanup;
  generateTextMock.mockReset();
  streamTextMock.mockReset();
});

function streamResult(output: unknown, failure?: Error) {
  const partialObjectStream = (async function* () {
    if (output) yield output;
  })();
  return {
    partialOutputStream: partialObjectStream,
    output: failure ? Promise.reject(failure) : Promise.resolve(output),
  };
}

afterEach(() => {
  cleanupStore();
  resetProviderEnv();
});

function filesFromFixture(): ProjectFile[] {
  const now = new Date().toISOString();
  return renderSiteFiles(makeSiteSpec()).map((file) => ({
    ...file,
    language: file.path.endsWith(".html") ? "html" : file.path.endsWith(".css") ? "css" : "text",
    source: "ai" as const,
    updatedAt: now,
  }));
}

describe("模型设置", () => {
  it("没有密钥时不再有 Mock 兜底，而是返回未配置状态", async () => {
    await expect(resolveProvider()).rejects.toBeInstanceOf(ModelNotConfiguredError);
    const status = await providerStatus();
    expect(status.configured).toBe(false);
    expect(status.mode).toBe("none");
    expect(status.label).toContain("未配置");
  });

  it("环境变量可以作为模型配置来源", async () => {
    process.env.OPENAI_API_KEY = "test-openai-key";
    expect((await resolveProvider()).name).toBe("openai");
    let status = await providerStatus();
    expect(status.mode).toBe("openai");
    expect(status.source).toBe("env");

    delete process.env.OPENAI_API_KEY;
    process.env.AI_GATEWAY_API_KEY = "test-gateway-key";
    expect((await resolveProvider()).name).toBe("gateway");
    status = await providerStatus();
    expect(status.mode).toBe("gateway");
  });

  it("选择“我的模型优先”后自有模型排第一，仍保留免费模型作为回退", async () => {
    process.env.ATOMS_FREE_MODELS = "on";
    process.env.OPENAI_API_KEY = "test-openai-key";
    process.env.OPENAI_MODEL = "custom-model";
    const customFirst = await resolveModelAttempts("custom-first");
    expect(customFirst[0].source).toBe("env");
    expect(customFirst[0].modelId).toBe("custom-model");
    expect(customFirst.some((item) => item.source === "free")).toBe(true);
    const freeFirst = await resolveModelAttempts("free-first");
    expect(freeFirst[0].source).toBe("free");
    expect(freeFirst.at(-1)?.modelId).toBe("custom-model");
  });

  it("保存页面设置后生效，且状态视图不回传 API Key", async () => {
    const secret = "sk-this-must-never-leave-the-server";
    const view = await saveModelSettings({
      provider: "openai",
      model: "custom-model",
      baseUrl: "https://example.com/v1",
      apiKey: secret,
    });
    expect(view.configured).toBe(true);
    expect(view.source).toBe("settings");
    expect(view.model).toBe("custom-model");
    expect(view.baseUrl).toBe("https://example.com/v1");
    expect(view.hasSavedSettings).toBe(true);
    expect(JSON.stringify(view)).not.toContain(secret);
    expect(await getModelSettingsView()).toEqual(view);
    expect((await resolveProvider()).name).toBe("openai");
    expect(generateTextMock).not.toHaveBeenCalled();
  });

  it("首次保存必须填写 API Key，清除保存设置后回退到环境变量", async () => {
    await expect(saveModelSettings({ provider: "openai", model: "custom-model" })).rejects.toThrow("API Key");
    await saveModelSettings({ provider: "openai", model: "custom-model", apiKey: "saved-key" });
    process.env.OPENAI_API_KEY = "env-key";
    process.env.OPENAI_MODEL = "env-model";
    expect((await providerStatus()).model).toBe("custom-model");

    const cleared = await clearStoredModelSettings();
    expect(cleared.configured).toBe(true);
    expect(cleared.source).toBe("env");
    expect(cleared.model).toBe("env-model");
    expect(cleared.hasSavedSettings).toBe(false);
  });
});

describe("模型候选列表", () => {
  it("为 OpenAI 兼容与 AI Gateway 都提供去重的候选模型", () => {
    for (const provider of ["openai", "gateway"] as const) {
      const values = MODEL_SUGGESTIONS[provider].map((item) => item.value);
      expect(values.length).toBeGreaterThanOrEqual(8);
      expect(new Set(values).size).toBe(values.length);
    }
    expect(MODEL_SUGGESTIONS.openai.map((item) => item.value)).toEqual(expect.arrayContaining(["deepseek-flash", "deepseek-v4-pro"]));
    expect(MODEL_SUGGESTIONS.openai.map((item) => item.value)).not.toContain("deepseek-v4.1-flash");
    expect(MODEL_SUGGESTIONS.gateway.map((item) => item.value)).toContain("deepseek/deepseek-v4.1-flash");
  });

  it("AI Gateway 候选使用 provider/model 的完整模型 ID", () => {
    for (const item of MODEL_SUGGESTIONS.gateway) {
      expect(item.value).toMatch(/^[a-z0-9-]+\/[A-Za-z0-9._-]+$/);
    }
  });
});

describe("网站生成", () => {
  it("默认优先使用无需 API Key 的匿名免费模型", async () => {
    process.env.ATOMS_FREE_MODELS = "on";
    const status = await providerStatus();
    expect(status.configured).toBe(true);
    expect(status.source).toBe("free");
    expect(status.label).toBe("免费模型");
    expect(status.model).toBe("kilo-auto/free");
    expect(getFreeModelStatus().enabled).toBe(true);

    streamTextMock.mockReturnValue(streamResult(makeSiteDraft()));
    const progress: string[] = [];
    const result = await generateSite({
      prompt: "为杭州一家精品咖啡品牌做官网",
      onProgress: (item) => {
        if (item.detail) progress.push(item.detail);
      },
    });
    expect(streamTextMock).toHaveBeenCalledTimes(1);
    expect(generateTextMock).not.toHaveBeenCalled();
    expect(result.provider).toBe("openai");
    expect(progress.some((detail) => detail.includes("正在整理蓝图"))).toBe(true);
  });

  it("免费模型全部失败后回退到环境变量里的自定义模型", async () => {
    process.env.ATOMS_FREE_MODELS = "on";
    process.env.OPENAI_API_KEY = "test-openai-key";
    streamTextMock.mockImplementation(() => streamResult(undefined, new Error("free unavailable")));
    generateTextMock.mockResolvedValueOnce({ output: makeSiteDraft() });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const result = await generateSite({ prompt: "为杭州一家精品咖啡品牌做官网" });
    expect(streamTextMock).toHaveBeenCalledTimes(4);
    expect(generateTextMock).toHaveBeenCalledTimes(1);
    expect(result.files.length).toBeGreaterThan(0);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("模型返回结构化蓝图后渲染出通过静态检查的多文件项目", async () => {
    process.env.OPENAI_API_KEY = "test-openai-key";
    generateTextMock.mockResolvedValue({ output: makeSiteDraft(), reasoningText: "先确认品牌定位，再规划页面结构。" });
    const result = await generateSite({ prompt: "为杭州一家精品咖啡品牌做官网" });
    expect(result.provider).toBe("openai");
    expect(generateTextMock).toHaveBeenCalledTimes(1);
    expect(result.reasoning).toBe("先确认品牌定位，再规划页面结构。");
    expect(result.files.some((file) => file.path === "index.html")).toBe(true);
    expect(runStaticChecks(result.files).ok).toBe(true);
  });

  it("未配置模型时不调用模型并提示去设置", async () => {
    await expect(generateSite({ prompt: "做一个咖啡品牌官网" })).rejects.toBeInstanceOf(ModelNotConfiguredError);
    expect(generateTextMock).not.toHaveBeenCalled();
  });

  it("模型请求失败时抛出错误，不再自动回退 Mock", async () => {
    process.env.OPENAI_API_KEY = "test-openai-key";
    generateTextMock.mockRejectedValueOnce(new Error("network down"));
    await expect(generateSite({ prompt: "做一个咖啡品牌官网" })).rejects.toBeInstanceOf(ModelRequestError);
    expect(generateTextMock).toHaveBeenCalledTimes(1);
  });

  it("模型首次返回不符合 schema 的站点蓝图时会自动重试一次", async () => {
    process.env.OPENAI_API_KEY = "test-openai-key";
    const schemaError = new NoObjectGeneratedError({
      message: "No object generated: response did not match schema.",
      text: "{}",
      response: {},
      usage: {} as never,
      finishReason: "stop",
    } as never);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    generateTextMock.mockRejectedValueOnce(schemaError).mockResolvedValueOnce({ output: makeSiteDraft() });
    const result = await generateSite({ prompt: "做一个社区咖啡店预约点单的页面" });
    expect(generateTextMock).toHaveBeenCalledTimes(2);
    expect(result.files.length).toBeGreaterThan(0);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("站点蓝图允许少量超量数组，渲染前会裁剪到页面需要的数量", async () => {
    process.env.OPENAI_API_KEY = "test-openai-key";
    const draft = makeSiteDraft({
      stats: [...makeSiteDraft().stats, { value: "5", label: "额外一条数据" }, { value: "6", label: "再多一条数据" }],
    });
    expect(siteDraftSchema.safeParse(draft).success).toBe(true);
    generateTextMock.mockResolvedValue({ output: draft });
    const result = await generateSite({ prompt: "为杭州一家精品咖啡品牌做官网" });
    expect(result.spec.stats).toHaveLength(4);
  });
});

describe("对话修改", () => {
  it("模型返回文件操作后通过校验并返回修改摘要", async () => {
    process.env.OPENAI_API_KEY = "test-openai-key";
    const files = filesFromFixture();
    const index = files.find((file) => file.path === "index.html")!;
    generateTextMock.mockResolvedValue({
      output: {
        summary: ["在首页底部加入注释"],
        reply: "已完成修改。",
        suggestions: ["继续调整颜色"],
        operations: [{
          path: "index.html",
          type: "write",
          content: index.content.replace("</body>", "<!-- edited by model --></body>"),
          reason: "加入注释",
        }],
      },
    });

    const proposal = await editSiteWithModel({ files, prompt: "在首页加一条注释" });
    expect(proposal.provider).toBe("openai");
    expect(proposal.summary).toEqual(["在首页底部加入注释"]);
    expect(proposal.operations).toHaveLength(1);
    expect(proposal.operations[0].path).toBe("index.html");
  });

  it("模型中没有任何文件变化时不再调用确定性修改器", async () => {
    process.env.OPENAI_API_KEY = "test-openai-key";
    generateTextMock.mockResolvedValue({
      output: { summary: [], reply: "不需要修改。", suggestions: [], operations: [] },
    });
    const proposal = await editSiteWithModel({ files: filesFromFixture(), prompt: "保持现状" });
    expect(proposal.operations).toEqual([]);
    expect(proposal.reply).toContain("不需要修改");
    expect(generateTextMock).toHaveBeenCalledTimes(1);
  });

  it("模型请求失败时保留原文件并抛出错误", async () => {
    process.env.OPENAI_API_KEY = "test-openai-key";
    generateTextMock.mockRejectedValueOnce(new Error("timeout"));
    await expect(editSiteWithModel({ files: filesFromFixture(), prompt: "改一下标题" })).rejects.toBeInstanceOf(ModelRequestError);
  });

  it("修改后组件丢失导出时，会把白屏错误反馈给模型并自动修复", async () => {
    process.env.OPENAI_API_KEY = "test-openai-key";
    const files = filesFromFixture();
    const original = files.find((file) => file.path === "src/components/MarketingSite.tsx")!.content;
    const repaired = original.replace(
      "export function MarketingSite() {",
      "export function MarketingSite() {\n  // automatically repaired",
    );
    generateTextMock
      .mockResolvedValueOnce({
        output: {
          summary: ["改了一下营销页"],
          reply: "已完成修改。",
          suggestions: ["继续调整"],
          operations: [{
            path: "src/components/MarketingSite.tsx",
            type: "write",
            content: "import { Box } from \"@mantine/core\";\n",
            reason: "测试用坏文件",
          }],
        },
      })
      .mockResolvedValueOnce({
        output: {
          summary: ["补全 MarketingSite 组件"],
          reply: "已补全缺失的产品组件。",
          suggestions: ["再调整首页"],
          operations: [{
            path: "src/components/MarketingSite.tsx",
            type: "write",
            content: repaired,
            reason: "恢复完整组件",
          }],
        },
      });

    const proposal = await editSiteWithModel({ files, prompt: "调整一下首页" });
    expect(generateTextMock).toHaveBeenCalledTimes(2);
    expect(proposal.autoRepairCount).toBe(1);
    expect(proposal.verification).toContain("自动修复");
    expect(proposal.summary).toContain("自动修复预览渲染问题");
    expect(proposal.reply).toContain("自动修复");
    expect(proposal.operations).toHaveLength(1);
    expect(proposal.operations[0].content).toContain("automatically repaired");
    const repairInput = generateTextMock.mock.calls[1][0] as { prompt: string };
    expect(repairInput.prompt).toContain("不存在的组件或导出");
    expect(repairInput.prompt).toContain("MarketingSite");
  });

  it("自动修复后回到修改前内容时，不提交坏版本而是成功回退", async () => {
    process.env.OPENAI_API_KEY = "test-openai-key";
    const files = filesFromFixture();
    const original = files.find((file) => file.path === "src/components/MarketingSite.tsx")!.content;
    const bad = "import { Box } from \"@mantine/core\";\n";
    const response = (content: string) => ({
      output: {
        summary: ["测试"],
        reply: "测试",
        suggestions: [],
        operations: [{ path: "src/components/MarketingSite.tsx", type: "write" as const, content, reason: "测试" }],
      },
    });
    generateTextMock.mockResolvedValueOnce(response(bad)).mockResolvedValueOnce(response(original));

    const proposal = await editSiteWithModel({ files, prompt: "调整一下首页" });
    expect(generateTextMock).toHaveBeenCalledTimes(2);
    expect(proposal.autoRepairCount).toBe(1);
    expect(proposal.operations).toEqual([]);
    expect(proposal.reply).toContain("回退到修改前");
    expect(proposal.verification).toContain("恢复修改前内容");
  });

  it("自动修复三次仍无法渲染时不返回坏修改，原文件保持不变", async () => {
    process.env.OPENAI_API_KEY = "test-openai-key";
    const files = filesFromFixture();
    generateTextMock.mockResolvedValue({
      output: {
        summary: ["改了一下营销页"],
        reply: "已完成修改。",
        suggestions: [],
        operations: [{
          path: "src/components/MarketingSite.tsx",
          type: "write",
          content: "import { Box } from \"@mantine/core\";\n",
          reason: "测试用坏文件",
        }],
      },
    });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(editSiteWithModel({ files, prompt: "调整一下首页" })).rejects.toThrow("自动修复 3 次后仍未通过");
    expect(generateTextMock).toHaveBeenCalledTimes(4);
    expect(files.find((file) => file.path === "src/components/MarketingSite.tsx")!.content).toContain("export function MarketingSite");
    warn.mockRestore();
  });
});

describe("自由生成", () => {
  it("从最小脚手架按明确需求自由生成页面，不套官网或任务看板模板", async () => {
    process.env.OPENAI_API_KEY = "test-openai-key";
    generateTextMock.mockResolvedValue({
      output: {
        summary: ["生成贪吃蛇游戏页面"],
        reply: "已生成一个可玩的贪吃蛇网页游戏。",
        suggestions: ["加一个难度选择", "把画布改成霓虹风格"],
        operations: [{
          path: "src/App.tsx",
          type: "write",
          content: "export default function App() { return <main><h1>贪吃蛇</h1><p>方向键控制</p></main>; }",
          reason: "自由设计游戏界面",
        }],
      },
    });
    const result = await generateFreeformSite({ prompt: "做一个贪吃蛇网页游戏，有计分和重开", name: "贪吃蛇", kind: "game" });
    expect(result.files.find((file) => file.path === "src/App.tsx")?.content).toContain("贪吃蛇");
    expect(result.files.some((file) => file.path.includes("MarketingSite"))).toBe(false);
    expect(result.files.some((file) => file.path.includes("TaskBoardApp"))).toBe(false);
    expect(result.summary).toContain("生成贪吃蛇游戏页面");
    const request = generateTextMock.mock.calls[0][0] as { system: string; prompt: string };
    expect(request.system).toContain("从零开始的新项目");
    expect(request.prompt).toContain("网页游戏");
    expect(request.prompt).toContain("贪吃蛇");
  });

  it("自由生成会通过流式 reasoning 实时回调中间思考", async () => {
    process.env.ATOMS_FREE_MODELS = "on";
    const output = {
      summary: ["生成贪吃蛇游戏页面"],
      reply: "已生成。",
      suggestions: [],
      operations: [{
        path: "src/App.tsx",
        type: "write" as const,
        content: "export default function App() { return <main><h1>贪吃蛇</h1></main>; }",
        reason: "创建页面",
      }],
    };
    const fullStream = (async function* () {
      yield { type: "reasoning-delta" as const, text: "先分析需求" };
      yield { type: "reasoning-delta" as const, text: "，再规划贪吃蛇页面" };
    })();
    streamTextMock.mockReturnValue({ fullStream, output: Promise.resolve(output) });
    const thoughts: string[] = [];
    const result = await generateFreeformSite({
      prompt: "做一个贪吃蛇网页游戏",
      name: "贪吃蛇",
      kind: "game",
      onReasoning: (update) => { thoughts.push(update.text); },
    });
    expect(generateTextMock).not.toHaveBeenCalled();
    expect(result.files.find((file) => file.path === "src/App.tsx")?.content).toContain("贪吃蛇");
    expect(thoughts.join("")).toContain("先分析需求，再规划贪吃蛇页面");
  });
});
