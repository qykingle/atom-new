"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Check, ChevronDown } from "lucide-react";

export interface ComboboxOption {
  value: string;
  meta?: string;
}

interface ComboboxProps {
  value: string;
  onChange: (value: string) => void;
  options: ComboboxOption[];
  ariaLabel: string;
  placeholder?: string;
  inputClassName?: string;
  emptyText?: string;
}

export function Combobox({
  value,
  onChange,
  options,
  ariaLabel,
  placeholder,
  inputClassName,
  emptyText = "没有匹配的候选，可直接使用当前输入。",
}: ComboboxProps) {
  const baseId = useId();
  const listboxId = `${baseId}-listbox`;
  const inputRef = useRef<HTMLInputElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);

  const normalizedQuery = query.trim().toLowerCase();
  const visibleOptions = useMemo(() => {
    if (!normalizedQuery) return options;
    return options.filter((option) => `${option.value} ${option.meta ?? ""}`.toLowerCase().includes(normalizedQuery));
  }, [options, normalizedQuery]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    document.getElementById(`${baseId}-option-${activeIndex}`)?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex, baseId]);

  function openList(selectFirst = false) {
    setQuery("");
    setActiveIndex(selectFirst ? 0 : -1);
    setOpen(true);
  }

  function closeList() {
    setOpen(false);
    setQuery("");
    setActiveIndex(-1);
  }

  function selectOption(nextValue: string) {
    onChange(nextValue);
    closeList();
    inputRef.current?.focus();
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        openList(true);
        return;
      }
      if (visibleOptions.length > 0) {
        setActiveIndex((index) => (index < 0 ? 0 : (index + 1) % visibleOptions.length));
      }
      return;
    }
    if (event.key === "ArrowUp") {
      if (!open) {
        event.preventDefault();
        openList(false);
        if (visibleOptions.length > 0) setActiveIndex(visibleOptions.length - 1);
        return;
      }
      event.preventDefault();
      if (visibleOptions.length > 0) {
        setActiveIndex((index) => (index <= 0 ? visibleOptions.length - 1 : index - 1));
      }
      return;
    }
    if (event.key === "Enter" && open && activeIndex >= 0 && visibleOptions[activeIndex]) {
      event.preventDefault();
      selectOption(visibleOptions[activeIndex].value);
      return;
    }
    if (event.key === "Escape" && open) {
      event.preventDefault();
      closeList();
      return;
    }
    if (event.key === "Tab") closeList();
  }

  return (
    <Popover.Root open={open} onOpenChange={(next) => (next ? setOpen(true) : closeList())}>
      <Popover.Anchor asChild>
        <div ref={anchorRef} className="relative">
          <input
            ref={inputRef}
            role="combobox"
            aria-label={ariaLabel}
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={listboxId}
            aria-activedescendant={open && activeIndex >= 0 ? `${baseId}-option-${activeIndex}` : undefined}
            value={value}
            onChange={(event) => {
              onChange(event.target.value);
              setQuery(event.target.value);
              setOpen(true);
              setActiveIndex(-1);
            }}
            onFocus={() => {
              if (!open) openList();
            }}
            onClick={() => {
              if (!open) openList();
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            autoComplete="off"
            spellCheck={false}
            className={`h-10 w-full rounded-lg border border-[#dfd9cd] bg-[#fcfbf8] px-3 text-[13px] text-[#2d2821] outline-none transition placeholder:text-[#aca498] focus:border-[#b6a386] focus:bg-white focus:ring-3 focus:ring-[#9b7f57]/10 ${inputClassName ?? ""}`}
          />
          <button
            type="button"
            tabIndex={-1}
            aria-label="展开模型候选"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              if (open) {
                closeList();
              } else {
                inputRef.current?.focus();
                openList();
              }
            }}
            className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-md text-[#8d8478] transition hover:bg-[#f1ece3] hover:text-[#5b4c3c]"
          >
            <ChevronDown className={`h-3.5 w-3.5 transition ${open ? "rotate-180" : ""}`} />
          </button>
        </div>
      </Popover.Anchor>

      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={5}
          collisionPadding={8}
          aria-label={`${ariaLabel}候选`}
          onOpenAutoFocus={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => event.preventDefault()}
          onInteractOutside={(event) => {
            if (anchorRef.current?.contains(event.target as Node)) event.preventDefault();
          }}
          className="z-[70] w-[min(440px,var(--radix-popover-content-available-width))] rounded-xl border border-[#ded7ca] bg-[#fffdf9] p-1 text-[#2f2922] shadow-[0_16px_44px_rgba(55,41,24,0.16)] outline-none"
        >
          <div className="flex items-center justify-between px-2.5 pb-1.5 pt-1.5 text-[10px] text-[#998e80]">
            <span>主流模型候选</span>
            <span>可直接输入</span>
          </div>
          <div id={listboxId} role="listbox" aria-label={`${ariaLabel}候选`} className="atoms-scrollbar max-h-[260px] overflow-y-auto">
            {visibleOptions.length > 0 ? (
              visibleOptions.map((option, index) => {
                const selected = option.value === value;
                const active = index === activeIndex;
                return (
                  <div
                    key={option.value}
                    id={`${baseId}-option-${index}`}
                    role="option"
                    aria-selected={selected}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => selectOption(option.value)}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12px] leading-5 transition ${
                      active ? "bg-[#f3ece1]" : ""
                    } ${selected ? "text-[#7c4a28]" : "text-[#2f2922]"}`}
                  >
                    <span className={`min-w-0 flex-1 truncate font-mono text-[11px] ${selected ? "font-semibold" : ""}`}>{option.value}</span>
                    {option.meta ? <span className="shrink-0 text-[10px] text-[#9a9286]">{option.meta}</span> : null}
                    {selected ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}
                  </div>
                );
              })
            ) : (
              <p className="px-2.5 py-2 text-[11px] leading-5 text-[#8d8375]">{emptyText}</p>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
