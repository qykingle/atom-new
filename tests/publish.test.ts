import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildVercelDeploymentPayload, getVercelConfig, PublishConfigurationError } from "@/lib/publish/vercel";
import { createProject } from "@/lib/projects/service";
import { publishProject } from "@/lib/projects/publish-service";
import { resetProviderEnv, useTemporaryStore } from "./fixtures";

const OWNER = "ws_publish_owner_123456";
let cleanupStore: () => void;

beforeEach(() => {
  cleanupStore = useTemporaryStore().cleanup;
  resetProviderEnv();
  delete process.env.VERCEL_TEAM_ID;
  delete process.env.VERCEL_PROJECT_NAME;
  delete process.env.VERCEL_DEPLOY_TARGET;
  vi.unstubAllGlobals();
});

afterEach(() => {
  cleanupStore();
  resetProviderEnv();
  vi.unstubAllGlobals();
});

describe("Vercel 发布配置", () => {
  it("缺少 VERCEL_TOKEN 时返回明确的配置错误", () => {
    expect(() => getVercelConfig()).toThrow(PublishConfigurationError);
    expect(() => getVercelConfig()).toThrow("VERCEL_TOKEN");
  });

  it("读取团队、项目名和部署目标配置", () => {
    process.env.VERCEL_TOKEN = " test-token ";
    process.env.VERCEL_TEAM_ID = "team_demo";
    process.env.VERCEL_PROJECT_NAME = "My Site";
    process.env.VERCEL_DEPLOY_TARGET = "preview";
    expect(getVercelConfig()).toEqual({
      token: "test-token",
      teamId: "team_demo",
      projectName: "My Site",
      target: "preview",
    });
  });

  it("构建真实静态文件部署 payload 并默认使用 production", async () => {
    const state = await createProject({ ownerId: OWNER, prompt: "为杭州一家精品咖啡品牌做官网", provider: "mock" });
    const payload = buildVercelDeploymentPayload(state);
    expect(payload.target).toBe("production");
    expect(payload.name).toMatch(/^atoms-/);
    expect(payload.name.length).toBeLessThanOrEqual(50);
    const index = payload.files.find((file) => file.file === "index.html");
    expect(index?.encoding).toBe("base64");
    expect(Buffer.from(index!.data, "base64").toString("utf8")).toContain("<!doctype html>");
  });

  it("未配置 Token 时发布接口返回配置错误且不修改项目", async () => {
    const state = await createProject({ ownerId: OWNER, prompt: "为杭州一家精品咖啡品牌做官网", provider: "mock" });
    await expect(publishProject(state.project.id, OWNER)).rejects.toBeInstanceOf(PublishConfigurationError);
    expect(state.versions).toHaveLength(1);
  });

  it("Vercel API 鉴权错误信息中的 Token 会被脱敏", async () => {
    process.env.VERCEL_TOKEN = "super-secret-token";
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: { message: "Invalid Bearer super-secret-token" } }), { status: 403 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const state = await createProject({ ownerId: OWNER, prompt: "为杭州一家精品咖啡品牌做官网", provider: "mock" });
    await expect(publishProject(state.project.id, OWNER)).rejects.toThrow(/Bearer \[redacted\]/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
