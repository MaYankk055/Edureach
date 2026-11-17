import { cn } from "@/lib/utils";

/** EduReach mark: an open book whose dotted path rises to a sun. Original artwork. */
export function LogoMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={cn("size-10 shrink-0", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <rect width="64" height="64" rx="16" fill="#2251CC" />
      <path
        d="M32 37.5c0-8.5 5-15 13-17.5"
        fill="none"
        stroke="#fff"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeDasharray="0.1 6.2"
      />
      <circle cx="47.5" cy="17.5" r="6.5" fill="#F5A524" />
      <path d="M10.5 41.5c7.5-4.6 15-4.6 21.5-.2V52c-6.5-4.4-14-4.4-21.5.2z" fill="#fff" />
      <path
        d="M53.5 41.5c-7.5-4.6-15-4.6-21.5-.2V52c6.5-4.4 14-4.4 21.5.2z"
        fill="#fff"
        opacity=".82"
      />
    </svg>
  );
}

export function Wordmark({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark className={compact ? "size-9" : "size-11"} />
      <span
        className={cn(
          "font-display text-primary-strong leading-none font-bold",
          compact ? "text-[22px]" : "text-[28px]",
        )}
      >
        EduReach{" "}
        <span
          className={cn(
            "bg-accent-soft text-accent-ink rounded-md px-1.5 align-[3px]",
            compact ? "text-sm" : "text-lg",
          )}
        >
          AI
        </span>
      </span>
    </span>
  );
}
