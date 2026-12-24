export type ModelPreference = "free-first" | "custom-first";

export const DEFAULT_MODEL_PREFERENCE: ModelPreference = "free-first";
export const MODEL_PREFERENCE_STORAGE_KEY = "atoms-model-preference-v1";
export const MODEL_PREFERENCE_HEADER = "x-atoms-model-preference";

export function parseModelPreference(value: unknown): ModelPreference | null {
  return value === "free-first" || value === "custom-first" ? value : null;
}

/** 仅浏览器端：当前标签页的模型优先级，关闭标签页自动恢复免费优先。 */
export function readBrowserModelPreference(): ModelPreference {
  if (typeof window === "undefined") return DEFAULT_MODEL_PREFERENCE;
  try {
    return parseModelPreference(window.sessionStorage.getItem(MODEL_PREFERENCE_STORAGE_KEY)) ?? DEFAULT_MODEL_PREFERENCE;
  } catch {
    return DEFAULT_MODEL_PREFERENCE;
  }
}

export function writeBrowserModelPreference(value: ModelPreference): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(MODEL_PREFERENCE_STORAGE_KEY, value);
}
