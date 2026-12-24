"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  CircleAlert,
  KeyRound,
  Loader2,
  RotateCcw,
  Save,
  Server,
  ShieldCheck,
} from "lucide-react";
import type { ProviderName } from "@/lib/types";
import { ApiRequestError, apiRequest } from "@/lib/client/api";
import { MODEL_SUGGESTIONS } from "@/lib/ai/model-catalog";
import {
  clearBrowserSessionModelSettings,
  readBrowserSessionModelSettings,
  writeBrowserSessionModelSettings,
} from "@/lib/ai/model-session";
import { Combobox } from "@/components/ui/combobox";
import { useConfirmDialog } from "@/components/ui/confirm-dialog";

interface ModelSettingsView {
  configured: boolean;
  provider: ProviderName | null;
  model: string;
  baseUrl: string;
  apiKeyConfigured: boolean;
  source: "session" | "settings" | "env" | "free" | "none";
  updatedAt: string | null;
  hasSavedSettings: boolean;
}

interface SettingsPayload {
  settings: ModelSettingsView;
  freeModels?: { enabled: boolean; models: Array<{ label: string; model: string }> };
}

const PROVIDER_OPTIONS: Array<{ value: ProviderName; label: string; description: string }> = [
  { value: "openai", label: "OpenAI 兼容", description: "OpenAI、DeepSeek、Moonshot 或任意兼容接口" },
  { value: "gateway", label: "AI Gateway", description: "Vercel AI Gateway 的模型接口" },
];

const PROVIDER_LABELS: Record<ProviderName, string> = {
  openai: "OpenAI 兼容",
  gateway: "AI Gateway",
};

function sourceLabel(settings: ModelSettingsView): string {
  if (settings.source === "session") return "仅当前标签页有效 · 关闭页面自动清除";
  if (settings.source === "free") return "内置免费模型 · 无需 API Key";
  if (settings.source === "settings") return "来自页面保存的设置";
  if (settings.source === "env") return "来自服务端环境变量";
  return "尚未配置";
}

export function ModelSettingsPanel() {
  const [payload, setPayload] = useState<SettingsPayload | null>(null);
  const [provider, setProvider] = useState<ProviderName>("openai");
  const [model, setModel] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { ask: confirm, dialog: confirmDialog } = useConfirmDialog();
  const freeModels = payload?.freeModels;
  const modelOptions = useMemo(
    () => MODEL_SUGGESTIONS[provider].map((item) => ({ value: item.value, meta: item.family })),
    [provider],
  );

  function applyPayload(next: SettingsPayload) {
    setPayload(next);
    setProvider(next.settings.provider ?? "openai");
    setModel(next.settings.model);
    setBaseUrl(next.settings.baseUrl ?? "");
    setApiKey("");
  }

  useEffect(() => {
    let cancelled = false;
    apiRequest<SettingsPayload>("/api/settings/model")
      .then((data) => {
        if (!cancelled) applyPayload(data);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "加载模型设置失败");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function chooseProvider(next: ProviderName) {
    setProvider(next);
    if (next === "gateway") setBaseUrl("");
    setNotice(null);
    setError(null);
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError(null);
    setNotice(null);
    if (!model.trim()) {
      setError("请输入模型名称。");
      return;
    }
    const existingSession = readBrowserSessionModelSettings();
    const nextApiKey = apiKey.trim() || existingSession?.apiKey || "";
    if (!nextApiKey) {
      setError("请输入 API Key。免费模型会自动优先尝试；填写的 Key 只用于当前标签页。");
      return;
    }
    if (baseUrl.trim() && !/^https?:\/\//i.test(baseUrl.trim())) {
      setError("接口地址需要以 http:// 或 https:// 开头");
      return;
    }
    setSaving(true);
    try {
      writeBrowserSessionModelSettings({
        provider,
        model: model.trim(),
        baseUrl: provider === "openai" ? baseUrl.trim() : "",
        apiKey: nextApiKey,
        updatedAt: new Date().toISOString(),
      });
      const data = await apiRequest<SettingsPayload>("/api/settings/model");
      applyPayload(data);
      setNotice("已保存到当前标签页。回首页右上角可一键切换「我的模型」；关闭页面后会自动清除。");
    } catch (reason) {
      setError(reason instanceof ApiRequestError ? reason.message : "保存模型设置失败，请稍后重试");
    } finally {
      setSaving(false);
    }
  }

  async function handleClear() {
    if (clearing) return;
    const hasSession = Boolean(readBrowserSessionModelSettings());
    const confirmed = await confirm({
      title: hasSession ? "清除当前标签页的临时 API Key？" : "清除服务端回退模型配置？",
      description: hasSession
        ? "关闭页面时它也会自动清除。"
        : "免费模型仍会优先尝试，之后的请求会在没有回退配置的情况下继续。",
      confirmLabel: hasSession ? "清除临时 Key" : "清除回退配置",
      tone: "danger",
    });
    if (!confirmed) return;
    setClearing(true);
    setError(null);
    setNotice(null);
    try {
      if (hasSession) {
        clearBrowserSessionModelSettings();
        setApiKey("");
      }
      const data = hasSession
        ? await apiRequest<SettingsPayload>("/api/settings/model")
        : await apiRequest<SettingsPayload>("/api/settings/model", { method: "DELETE" });
      applyPayload(data);
      setNotice(hasSession ? "已清除当前标签页的临时 API Key。" : "已清除服务端保存的模型设置。");
    } catch (reason) {
      setError(reason instanceof ApiRequestError ? reason.message : "清除模型设置失败，请稍后重试");
    } finally {
      setClearing(false);
    }
  }

  const settings = payload?.settings;

  return (
    <div className="min-h-dvh bg-[#f8f7f3] text-[#1d1b17]">
      <div className="mx-auto w-full max-w-[760px] px-5 pb-16 pt-8 sm:px-8 sm:pt-12">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[12px] text-[#716b61] transition hover:text-[#1d1b17]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            返回首页
          </Link>
          <span className="text-[12px] font-medium text-[#8b857a]">Atoms</span>
        </div>

        <header className="mt-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#9a8f7e]">MODEL SETTINGS</p>
          <h1 className="mt-2 text-[28px] font-semibold tracking-[-0.03em] sm:text-[32px]">模型设置</h1>
          <p className="mt-3 max-w-[560px] text-[13px] leading-6 text-[#777166]">
            默认使用内置免费模型，免费通道不可用时回退到你填写的 API Key。保存后可在首页右上角一键切换「我的模型优先」；偏好与 Key 只对当前标签页有效，关闭页面自动清除。
          </p>
        </header>

        {loading ? (
          <div className="mt-8 space-y-3">
            <div className="atoms-shimmer h-20 rounded-2xl" />
            <div className="atoms-shimmer h-64 rounded-2xl" />
          </div>
        ) : !payload ? (
          <div className="mt-8 flex items-start gap-2.5 rounded-2xl border border-[#ecc3ba] bg-[#fff6f3] px-4 py-3 text-[12px] text-[#a14439]">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            {error ?? "加载模型设置失败"}
          </div>
        ) : (
          <>
            <section
              className={`mt-7 flex items-start gap-3 rounded-2xl border px-4 py-3.5 ${
                freeModels?.enabled || settings?.configured
                  ? "border-[#c8ddce] bg-[#f4faf5]"
                  : "border-[#ead8bd] bg-[#fffaf1]"
              }`}
            >
              <span
                className={`mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                  freeModels?.enabled || settings?.configured ? "bg-[#deefe3] text-[#347150]" : "bg-[#f4e6d1] text-[#99632c]"
                }`}
              >
                {freeModels?.enabled || settings?.configured ? <Check className="h-4 w-4" /> : <CircleAlert className="h-4 w-4" />}
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-[#322c25]">
                  {freeModels?.enabled
                    ? settings?.configured
                      ? `免费优先 · 回退配置：${settings.provider ? PROVIDER_LABELS[settings.provider] : ""} / ${settings.model}`
                      : "免费优先 · 无需 API Key"
                    : settings?.configured
                    ? `当前生效：${settings.provider ? PROVIDER_LABELS[settings.provider] : ""} / ${settings.model}`
                    : "当前还没有可用模型"}
                </p>
                <p className="mt-1 text-[11px] leading-5 text-[#827a6e]">
                  {freeModels?.enabled
                    ? `先按顺序尝试 ${freeModels.models.map((item) => item.label).join(" → ")}`
                    : settings ? sourceLabel(settings) : ""}
                  {settings?.updatedAt ? ` · 保存于 ${new Date(settings.updatedAt).toLocaleString("zh-CN")}` : ""}
                </p>
                {freeModels?.enabled && settings?.configured ? (
                  <p className="mt-0.5 text-[11px] leading-5 text-[#827a6e]">
                    免费全部不可用时：{sourceLabel(settings)}
                  </p>
                ) : null}
              </div>
            </section>

            <form
              onSubmit={handleSave}
              className="mt-4 rounded-2xl border border-[#e1dcd2] bg-white p-5 shadow-[0_18px_50px_rgba(45,39,29,0.04)] sm:p-6"
            >
              <fieldset>
                <legend className="text-[13px] font-semibold text-[#2c2721]">模型服务</legend>
                <p className="mt-1 text-[11px] leading-5 text-[#8b8377]">选择一个当前要使用的模型接口。</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {PROVIDER_OPTIONS.map((option) => {
                    const active = provider === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => chooseProvider(option.value)}
                        className={`rounded-xl border p-3 text-left transition ${
                          active
                            ? "border-[#7f6b54] bg-[#fbf8f2] shadow-[0_0_0_2px_rgba(127,107,84,0.08)]"
                            : "border-[#e5e0d6] bg-white hover:border-[#cbbda9]"
                        }`}
                      >
                        <span className="flex items-center gap-2 text-[12px] font-semibold text-[#2d2720]">
                          {option.value === "openai" ? <Server className="h-3.5 w-3.5" /> : <span className="text-[13px]">✦</span>}
                          {option.label}
                        </span>
                        <span className="mt-1 block text-[11px] leading-5 text-[#8d8579]">{option.description}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className="block sm:col-span-1">
                  <span className="mb-1.5 block text-[12px] font-medium text-[#423b32]">
                    API Key <span className="font-normal text-[#a39b8f]">（回退用，仅当前标签页）</span>
                  </span>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#a1998c]" />
                    <input
                      type="password"
                      value={apiKey}
                      onChange={(event) => setApiKey(event.target.value)}
                      autoComplete="off"
                      placeholder={
                        settings?.source === "session"
                          ? "当前标签页已保存，留空保持不变"
                          : settings?.hasSavedSettings
                            ? "可选：填写临时 Key 覆盖回退配置"
                            : "免费模型不可用时回退，填写 API Key"
                      }
                      className="h-10 w-full rounded-lg border border-[#dfd9cd] bg-[#fcfbf8] pl-9 pr-3 text-[13px] text-[#2d2821] outline-none transition placeholder:text-[#aca498] focus:border-[#b6a386] focus:bg-white focus:ring-3 focus:ring-[#9b7f57]/10"
                    />
                  </div>
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-[12px] font-medium text-[#423b32]">模型名称</span>
                  <Combobox
                    value={model}
                    onChange={setModel}
                    options={modelOptions}
                    ariaLabel="模型名称"
                    placeholder="从候选选择，或直接输入"
                  />
                  <span className="mt-1.5 block text-[10px] leading-4 text-[#9a9286]">
                    常用模型候选会随服务商变化，也可以直接输入；模型名必须与接口地址配套。
                  </span>
                </label>

                {provider === "openai" ? (
                  <label className="block sm:col-span-2">
                    <span className="mb-1.5 block text-[12px] font-medium text-[#423b32]">
                      接口地址 <span className="font-normal text-[#a39b8f]">（可选）</span>
                    </span>
                    <input
                      value={baseUrl}
                      onChange={(event) => setBaseUrl(event.target.value)}
                      placeholder="留空使用 OpenAI 默认地址；自定义接口请填完整地址"
                      className="h-10 w-full rounded-lg border border-[#dfd9cd] bg-[#fcfbf8] px-3 text-[13px] text-[#2d2821] outline-none transition placeholder:text-[#aca498] focus:border-[#b6a386] focus:bg-white focus:ring-3 focus:ring-[#9b7f57]/10"
                    />
                    <span className="mt-1.5 block text-[10px] text-[#9a9286]">例如 https://api.deepseek.com/v1</span>
                  </label>
                ) : null}
              </div>

              <p className="mt-4 flex items-start gap-2 text-[11px] leading-5 text-[#8f877a]">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6d8c75]" />
                {freeModels?.enabled
                  ? "填写的 API Key 只保存在当前标签页的 sessionStorage，关闭页面后自动清除。免费模型仍会优先尝试，失败后才会回退到你填写的 Key 或服务端配置。"
                  : settings?.source === "env" && !settings.hasSavedSettings
                    ? "当前配置来自环境变量。要保存页面设置，请重新填写 API Key；也可以不修改，继续使用环境变量。"
                    : "保存后，新建项目和后续对话会使用这里的当前标签页配置；关闭页面自动清除，不写入服务端。"}
              </p>

              {error ? (
                <div className="mt-4 flex items-start gap-2 rounded-lg border border-[#ecc3ba] bg-[#fff6f3] px-3 py-2 text-[12px] text-[#a14439]">
                  <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {error}
                </div>
              ) : null}
              {notice ? (
                <div className="mt-4 flex items-start gap-2 rounded-lg border border-[#c8ddce] bg-[#f4faf5] px-3 py-2 text-[12px] text-[#347150]">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {notice}
                </div>
              ) : null}

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#efebe2] pt-4">
                <p className="text-[11px] text-[#999185]">切换服务后，请确认模型名称与接口匹配；临时 Key 关闭页面即失效。</p>
                <div className="flex items-center gap-2">
                  {settings?.source === "session" || settings?.hasSavedSettings ? (
                    <button
                      type="button"
                      onClick={() => void handleClear()}
                      disabled={clearing || saving}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#e1dbd0] bg-white px-3 text-[12px] text-[#726a5d] transition hover:border-[#c8bca9] disabled:opacity-60"
                    >
                      {clearing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
                      {settings.source === "session" ? "清除当前标签页 Key" : "清除服务端回退配置"}
                    </button>
                  ) : null}
                  <button
                    type="submit"
                    disabled={saving || clearing}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1d1b17] px-4 text-[12px] font-semibold text-[#fffdf8] transition hover:bg-[#34302a] disabled:cursor-not-allowed disabled:bg-[#b9b2a7]"
                  >
                    {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    {saving ? "保存中" : "保存到当前标签页"}
                  </button>
                </div>
              </div>
            </form>
          </>
        )}
      </div>
      {confirmDialog}
    </div>
  );
}
