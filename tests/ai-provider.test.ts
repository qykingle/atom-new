import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runStaticChecks } from "@/lib/projects/runtime-check";

const { generateTextMock } = vi.hoisted(() => ({ generateTextMock: vi.fn() }));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ai")>();
  return { ...actual, generateText: generateTextMock };
});

import { editSiteWithModel } from "@/lib/ai/edit-site";
import { generateSite } from "@/lib/ai/build-site";
import { resolveProvider } from "@/lib/ai/provider";

beforeEach(() => {
  delete process.env.OPENAI_API_KEY;
  delete process.env.AI_GATEWAY_API_KEY;
  delete process.env.VERCEL_OIDC_TOKEN;
  generateTextMock.mockReset();
});

afterEach(() => {
  delete process.env.OPENAI_API_KEY;
  delete process.env.AI_GATEWAY_API_KEY;
  delete process.env.VERCEL_OIDC_TOKEN;
});

describe("模型提供方解析", () => {
  it("没有任何密钥时自动选择 Mock", () => {
    const resolved = resolveProvider("auto");
    expect(resolved.name).toBe("mock");
    expect(resolved.model).toBeNull();
    expect(resolved.configured).toBe(false);
    expect(resolved.note).toContain("Mock");
  });

  it("OpenAI、Gateway 和显式 Mock 的选择优先级正确", () => {
    process.env.OPENAI_API_KEY = "test-openai-key";
    expect(resolveProvider("auto").name).toBe("openai");
    expect(resolveProvider("mock").name).toBe("mock");

    delete process.env.OPENAI_API_KEY;
    process.env.AI_GATEWAY_API_KEY = "test-gateway-key";
    expect(resolveProvider("auto").name).toBe("gateway");
    expect(resolveProvider("gateway").configured).toBe(true);
  });

  it("显式选择 OpenAI 但没有密钥时降级为 Mock 并说明原因", () => {
    const resolved = resolveProvider("openai");
    expect(resolved.name).toBe("mock");
    expect(resolved.note).toContain("OPENAI_API_KEY");
  });
});

describe("网站生成", () => {
  it("无密钥时使用 Mock 完整生成可运行项目", async () => {
    const result = await generateSite({ prompt: "为杭州一家精品咖啡品牌做官网" });
    expect(result.provider).toBe("mock");
    expect(result.fallbackUsed).toBe(false);
    expect(result.files.some((file) => file.path === "index.html")).toBe(true);
    expect(runStaticChecks(result.files).ok).toBe(true);
  });

  it("请求真实模型但未配置密钥时标记为回退", async () => {
    const result = await generateSite({ prompt: "做一个活动落地页", provider: "openai" });
    expect(result.provider).toBe("mock");
    expect(result.fallbackUsed).toBe(true);
    expect(result.fallbackNote).toContain("未配置 OPENAI_API_KEY");
    expect(generateTextMock).not.toHaveBeenCalled();
  });

  it("真实模型请求失败时自动回退且不抛错", async () => {
    process.env.OPENAI_API_KEY = "test-openai-key";
    generateTextMock.mockRejectedValueOnce(new Error("network down"));
    const result = await generateSite({ prompt: "做一个轻量任务看板", provider: "openai" });
    expect(generateTextMock).toHaveBeenCalledTimes(1);
    expect(result.provider).toBe("mock");
    expect(result.fallbackUsed).toBe(true);
    expect(result.fallbackNote).toContain("真实模型请求失败");
    expect(runStaticChecks(result.files).ok).toBe(true);
  });
});

describe("对话修改模型", () => {
  it("模型请求失败时返回空操作与回退说明，由确定性引擎接管", async () => {
    process.env.OPENAI_API_KEY = "test-openai-key";
    generateTextMock.mockRejectedValueOnce(new Error("timeout"));
    const base = await generateSite({ prompt: "做一个咖啡品牌官网", provider: "mock" });
    const now = new Date().toISOString();
    const proposal = await editSiteWithModel({
      files: base.files.map((file) => ({ ...file, language: "text", source: "ai" as const, updatedAt: now })),
      prompt: "把背景改成米白色",
      provider: "openai",
    });
    expect(proposal.provider).toBe("mock");
    expect(proposal.operations).toEqual([]);
    expect(proposal.usedFallback).toBe(true);
    expect(proposal.fallbackNote).toContain("切换确定性引擎");
  });

  it("Mock 模式不调用外部模型", async () => {
    const base = await generateSite({ prompt: "做一个咖啡品牌官网", provider: "mock" });
    const now = new Date().toISOString();
    const proposal = await editSiteWithModel({
      files: base.files.map((file) => ({ ...file, language: "text", source: "ai" as const, updatedAt: now })),
      prompt: "把背景改成米白色",
      provider: "mock",
    });
    expect(proposal.usedFallback).toBe(false);
    expect(proposal.operations).toEqual([]);
    expect(generateTextMock).not.toHaveBeenCalled();
  });
});
