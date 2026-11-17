import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: ReactNode;
  error?: string | null;
}

/** Labelled text input with hint and error wired to aria-describedby. */
export const Field = forwardRef<HTMLInputElement, FieldProps>(
  ({ label, hint, error, className, id, ...props }, ref) => {
    const autoId = useId();
    const inputId = id ?? autoId;
    const hintId = `${inputId}-hint`;
    const errorId = `${inputId}-error`;
    const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ");
    return (
      <div className="flex flex-col gap-1.5">
        <label htmlFor={inputId} className="text-base font-semibold">
          {label}
        </label>
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={cn(
            "border-rule-strong bg-page text-ink-text placeholder:text-muted focus-visible:border-ink focus-visible:outline-focus aria-invalid:border-margin min-h-14 rounded-lg border-2 px-4 text-lg focus-visible:outline-3 focus-visible:outline-offset-1",
            className,
          )}
          {...props}
        />
        {hint ? (
          <p id={hintId} className="text-muted text-sm">
            {hint}
          </p>
        ) : null}
        {error ? (
          <p id={errorId} role="alert" className="text-margin text-sm font-semibold">
            {error}
          </p>
        ) : null}
      </div>
    );
  },
);
Field.displayName = "Field";
