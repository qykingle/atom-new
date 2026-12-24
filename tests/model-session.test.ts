// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiRequest } from "@/lib/client/api";
import {
  clearBrowserSessionModelSettings,
  decodeSessionModelHeader,
  encodeSessionModelHeader,
  readBrowserSessionModelSettings,
  SESSION_MODEL_HEADER,
  writeBrowserSessionModelSettings,
} from "@/lib/ai/model-session";

const settings = {
  provider: "openai" as const,
  model: "my-model",
  baseUrl: "https://example.com/v1",
  apiKey: "test-session-secret",
  updatedAt: "2026-12-24T10:00:00.000Z",
};

beforeEach(() => {
  window.sessionStorage.clear();
});

describe("当前标签页的临时模型设置", () => {
  it("只写入 sessionStorage，并且可以清除", () => {
    writeBrowserSessionModelSettings(settings);
    expect(readBrowserSessionModelSettings()).toEqual(settings);
    expect(window.localStorage.length).toBe(0);

    clearBrowserSessionModelSettings();
    expect(readBrowserSessionModelSettings()).toBeNull();
  });

  it("同源 apiRequest 会附带当前标签页的配置头", async () => {
    writeBrowserSessionModelSettings(settings);
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("{}", { status: 200, headers: { "content-type": "application/json" } }),
    );
    await apiRequest<Record<string, unknown>>("/api/status");

    const init = fetchSpy.mock.calls[0][1] as RequestInit;
    const headers = new Headers(init.headers);
    expect(decodeSessionModelHeader(headers.get(SESSION_MODEL_HEADER))).toEqual(settings);
    fetchSpy.mockRestore();
  });

  it("会话头可以无损编码和解码，非法值会被拒绝", () => {
    expect(decodeSessionModelHeader(encodeSessionModelHeader(settings))).toEqual(settings);
    expect(decodeSessionModelHeader("%7Bbad")).toBeNull();
    expect(decodeSessionModelHeader(null)).toBeNull();
  });
});
