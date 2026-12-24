"use client";

import { useCallback, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AlertTriangle, X } from "lucide-react";

export interface ConfirmDialogOptions {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "default" | "danger";
}

interface ConfirmDialogProps extends ConfirmDialogOptions {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  onConfirm,
  title,
  description,
  confirmLabel = "确定",
  cancelLabel = "取消",
  tone = "default",
}: ConfirmDialogProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[110] bg-[#1c1813]/40 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[111] w-[calc(100%-2rem)] max-w-[430px] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-[#e1d6c7] bg-[#fffdf9] p-5 shadow-[0_24px_80px_rgba(30,22,14,0.22)] focus:outline-none">
          <div className="flex items-start gap-3">
            {tone === "danger" ? (
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#f8e8e2] text-[#a34537]">
                <AlertTriangle className="h-4 w-4" />
              </span>
            ) : null}
            <div className="min-w-0 flex-1">
              <Dialog.Title className="text-[15px] font-semibold leading-6 text-[#2b251f]">{title}</Dialog.Title>
              <Dialog.Description className="mt-1 text-[12px] leading-5 text-[#776d60]">
                {description}
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="关闭"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#9a8e7f] transition hover:bg-[#f2ebe1] hover:text-[#3a3229]"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>
          <div className="mt-5 flex items-center justify-end gap-2">
            <Dialog.Close asChild>
              <button
                type="button"
                className="h-9 rounded-lg border border-[#e1d8cb] bg-white px-3.5 text-[12px] font-medium text-[#6b5f51] transition hover:border-[#cdbfac] hover:bg-[#fbf8f2]"
              >
                {cancelLabel}
              </button>
            </Dialog.Close>
            <button
              type="button"
              onClick={onConfirm}
              className={`h-9 rounded-lg px-4 text-[12px] font-semibold text-white transition ${
                tone === "danger"
                  ? "bg-[#9b3b2e] hover:bg-[#823026]"
                  : "bg-[#2a251f] text-[#fffaf2] hover:bg-[#3a3028]"
              }`}
            >
              {confirmLabel}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/**
 * 用受控 Radix Dialog 替代 window.confirm。
 * 用法：const confirm = useConfirmDialog(); if (!(await confirm.ask({...}))) return;
 * 然后在组件 JSX 里渲染 confirm.dialog。
 */
export function useConfirmDialog() {
  const [options, setOptions] = useState<ConfirmDialogOptions | null>(null);
  const resolver = useRef<((confirmed: boolean) => void) | null>(null);

  const ask = useCallback((next: ConfirmDialogOptions) => {
    resolver.current?.(false);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
      setOptions(next);
    });
  }, []);

  const finish = useCallback((confirmed: boolean) => {
    resolver.current?.(confirmed);
    resolver.current = null;
    setOptions(null);
  }, []);

  const dialog = (
    <ConfirmDialog
      open={Boolean(options)}
      onOpenChange={(open) => {
        if (!open) finish(false);
      }}
      onConfirm={() => finish(true)}
      title={options?.title ?? ""}
      description={options?.description ?? ""}
      confirmLabel={options?.confirmLabel}
      cancelLabel={options?.cancelLabel}
      tone={options?.tone}
    />
  );

  return { ask, dialog };
}
