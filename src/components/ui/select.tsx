"use client";

import * as RadixSelect from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import type { ReactNode } from "react";

export interface SelectOption {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}

interface SelectProps {
  value: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  ariaLabel: string;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  contentClassName?: string;
}

export function Select({
  value,
  onValueChange,
  options,
  ariaLabel,
  disabled,
  placeholder,
  className,
  contentClassName,
}: SelectProps) {
  const selectedOption = options.find((option) => option.value === value);

  return (
    <RadixSelect.Root value={value} onValueChange={onValueChange} disabled={disabled}>
      <RadixSelect.Trigger
        aria-label={ariaLabel}
        className={`group inline-flex items-center justify-between gap-1.5 rounded-lg text-left outline-none transition focus-visible:ring-2 focus-visible:ring-[#b6a386]/30 disabled:cursor-not-allowed disabled:opacity-60 data-[state=open]:border-[#b98e66] ${className ?? ""}`}
      >
        <RadixSelect.Value placeholder={placeholder} className="min-w-0 truncate">
          {selectedOption?.label}
        </RadixSelect.Value>
        <RadixSelect.Icon asChild>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-55 transition group-data-[state=open]:rotate-180" />
        </RadixSelect.Icon>
      </RadixSelect.Trigger>

      <RadixSelect.Portal>
        <RadixSelect.Content
          position="popper"
          sideOffset={5}
          collisionPadding={8}
          className={`z-[70] max-h-[var(--radix-select-content-available-height)] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-xl border border-[#ded7ca] bg-[#fffdf9] p-1 text-[#2f2922] shadow-[0_16px_44px_rgba(55,41,24,0.16)] ${contentClassName ?? ""}`}
        >
          <RadixSelect.ScrollUpButton className="flex h-5 items-center justify-center text-[#8e8375]">
            <ChevronUp className="h-3 w-3" />
          </RadixSelect.ScrollUpButton>
          <RadixSelect.Viewport className="max-h-[min(320px,var(--radix-select-content-available-height))] overflow-y-auto">
            {options.map((option) => (
              <RadixSelect.Item
                key={option.value}
                value={option.value}
                disabled={option.disabled}
                className="relative flex cursor-pointer select-none items-center gap-2 rounded-lg py-1.5 pl-2.5 pr-8 text-[12px] leading-5 outline-none transition data-[disabled]:pointer-events-none data-[disabled]:opacity-40 data-[highlighted]:bg-[#f3ece1] data-[highlighted]:text-[#2b241d] data-[state=checked]:font-medium data-[state=checked]:text-[#7c4a28]"
              >
                <RadixSelect.ItemText className="min-w-0 whitespace-normal">{option.label}</RadixSelect.ItemText>
                <RadixSelect.ItemIndicator className="absolute right-2.5 inline-flex items-center">
                  <Check className="h-3.5 w-3.5" />
                </RadixSelect.ItemIndicator>
              </RadixSelect.Item>
            ))}
          </RadixSelect.Viewport>
          <RadixSelect.ScrollDownButton className="flex h-5 items-center justify-center text-[#8e8375]">
            <ChevronDown className="h-3 w-3" />
          </RadixSelect.ScrollDownButton>
        </RadixSelect.Content>
      </RadixSelect.Portal>
    </RadixSelect.Root>
  );
}
