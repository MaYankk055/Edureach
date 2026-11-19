import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/** Large selectable card used for onboarding answers (radio semantics via aria-pressed). */
export function Choice({
  selected,
  icon,
  title,
  hint,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  selected?: boolean;
  icon?: ReactNode;
  title: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        "bg-card flex min-h-16 w-full items-center gap-3.5 rounded-2xl border-[1.5px] p-3.5 text-left transition-colors",
        selected ? "border-primary bg-primary-soft" : "border-line hover:border-primary/50",
        className,
      )}
      {...props}
    >
      {icon}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[17px] leading-snug font-bold">{title}</span>
        {hint ? <span className="text-muted text-sm leading-snug">{hint}</span> : null}
      </span>
      <span
        aria-hidden
        className={cn(
          "grid size-6 shrink-0 place-items-center rounded-full border-2",
          selected ? "border-primary bg-primary text-on-solid" : "border-line",
        )}
      >
        {selected ? <Check className="size-4" strokeWidth={3} /> : null}
      </span>
    </button>
  );
}
