// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_MODEL_PREFERENCE,
  MODEL_PREFERENCE_STORAGE_KEY,
  parseModelPreference,
  readBrowserModelPreference,
  writeBrowserModelPreference,
} from "@/lib/ai/model-preference";

describe("模型优先级偏好", () => {
  beforeEach(() => window.sessionStorage.clear());

  it("默认免费优先，切换后仅保存在当前标签页", () => {
    expect(readBrowserModelPreference()).toBe(DEFAULT_MODEL_PREFERENCE);
    writeBrowserModelPreference("custom-first");
    expect(window.sessionStorage.getItem(MODEL_PREFERENCE_STORAGE_KEY)).toBe("custom-first");
    expect(readBrowserModelPreference()).toBe("custom-first");
  });

  it("非法存储值回退到免费优先，关闭标签页不会保留偏好", () => {
    window.sessionStorage.setItem(MODEL_PREFERENCE_STORAGE_KEY, "whatever");
    expect(readBrowserModelPreference()).toBe("free-first");
    expect(parseModelPreference("custom-first")).toBe("custom-first");
    expect(parseModelPreference("other")).toBeNull();
  });
});
