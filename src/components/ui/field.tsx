import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  icon?: ReactNode;
}

/** Labelled text input with optional hint and error, wired up for screen readers. */
export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field(
  { label, hint, error, icon, className, id, ...props },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={inputId} className="font-semibold">
        {label}
        {hint ? (
          <span id={hintId} className="text-muted font-normal">
            {" "}
            ({hint})
          </span>
        ) : null}
      </label>
      <div
        className={cn(
          "focus-field bg-card focus-within:border-primary flex min-h-13 items-center gap-2.5 rounded-xl border-[1.5px] px-3.5",
          error ? "border-danger" : "border-line",
        )}
      >
        {icon ? <span className="text-muted [&_svg]:size-5">{icon}</span> : null}
        <input
          ref={ref}
          id={inputId}
          aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined}
          aria-invalid={error ? true : undefined}
          className="placeholder:text-muted/70 min-w-0 flex-1 bg-transparent py-3 text-base outline-none"
          {...props}
        />
      </div>
      {error ? (
        <p id={errorId} role="alert" className="text-danger text-sm font-semibold">
          {error}
        </p>
      ) : null}
    </div>
  );
});
