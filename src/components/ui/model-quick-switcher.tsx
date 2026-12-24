"use client";

import { useState } from "react";
import { Select } from "@/components/ui/select";
import { writeBrowserModelPreference, type ModelPreference } from "@/lib/ai/model-preference";
import type { SystemStatus } from "@/lib/client/workspace";

/**
 * 首页右上角的模型快选。只切换“优先顺序”，不会要求用户重新输入 Key；
 * 优先自己的模型失败后仍会自动回退到免费模型。
 */
export function ModelQuickSwitcher({
  ai,
  onChanged,
}: {
  ai: SystemStatus["ai"];
  onChanged?: () => void | Promise<void>;
}) {
  const [switching, setSwitching] = useState(false);
  const [failed, setFailed] = useState(false);
  const canChoose = ai.freeEnabled && ai.customConfigured;

  async function choose(value: string) {
    if (value === ai.preference) return;
    const next = value as ModelPreference;
    writeBrowserModelPreference(next);
    setSwitching(true);
    setFailed(false);
    try {
      await onChanged?.();
    } catch {
      setFailed(true);
    } finally {
      setSwitching(false);
    }
  }

  if (!canChoose) {
    return (
      <span className="inline-flex items-center gap-2 text-[11px] text-[#8b857a]">
        <span className={`h-1.5 w-1.5 rounded-full ${ai.configured ? "bg-[#4e8965]" : "bg-[#c07c3e]"}`} />
        {ai.configured ? `${ai.label} · ${ai.model}` : "尚未配置模型"}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] text-[#8b857a]" title="只影响当前标签页；切到我的模型后，失败仍会回退到免费模型">
      <span className={`h-1.5 w-1.5 rounded-full ${ai.configured ? "bg-[#4e8965]" : "bg-[#c07c3e]"}`} />
      <Select
        value={ai.preference}
        onValueChange={(value) => void choose(value)}
        ariaLabel="选择生成模型"
        disabled={switching}
        options={[
          {
            value: "free-first",
            label: ai.preference === "free-first" ? `免费模型 · ${ai.model ?? ""}` : "免费模型优先",
          },
          {
            value: "custom-first",
            label: `我的模型 · ${ai.customModel ?? ""}`,
          },
        ]}
        className="h-7 max-w-[280px] border border-[#ded6ca] bg-white/70 px-2 text-[11px] text-[#655c50] hover:border-[#c8b59e]"
      />
      {failed ? <span className="text-[10px] text-[#a14439]">切换失败</span> : null}
    </span>
  );
}
