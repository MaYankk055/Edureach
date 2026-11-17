"use client";

import { Delete } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/**
 * Large on-screen PIN keypad (no system keyboard: bigger targets, works for children
 * who can't yet type, and the PIN never lands in keyboard suggestion history).
 */
export function PinPad({
  value,
  onChange,
  length = 4,
  disabled,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  length?: number;
  disabled?: boolean;
  label: string;
}) {
  const t = useTranslations("common");
  const press = (d: string) => {
    if (!disabled && value.length < length) onChange(value + d);
  };
  return (
    <div className="flex flex-col items-center gap-6">
      <div role="status" aria-label={`${label}: ${value.length}/${length}`} className="flex gap-4">
        {Array.from({ length }, (_, i) => (
          <span
            key={i}
            className={cn("border-ink size-5 rounded-full border-2", i < value.length && "bg-ink")}
          />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-3" role="group" aria-label={label}>
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <Key key={d} onClick={() => press(d)} disabled={disabled}>
            {d}
          </Key>
        ))}
        <span />
        <Key onClick={() => press("0")} disabled={disabled}>
          0
        </Key>
        <Key
          onClick={() => onChange(value.slice(0, -1))}
          disabled={disabled || value.length === 0}
          aria-label={t("back")}
        >
          <Delete aria-hidden className="size-7" />
        </Key>
      </div>
    </div>
  );
}

function Key(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className="border-rule-strong bg-page text-ink-text active:bg-rule-soft focus-visible:outline-focus flex size-18 items-center justify-center rounded-full border-2 text-2xl font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 disabled:opacity-40"
    />
  );
}
