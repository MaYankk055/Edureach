"use client";

import { useTranslations } from "next-intl";
import { useActiveProfile } from "@/components/providers";
import { useAiUsage } from "@/lib/ai/client";

/** Default fair-use limit until the server reports AI_DAILY_LIMIT with the first answer. */
export const DEFAULT_AI_DAILY_LIMIT = 30;

/**
 * Fair-use meter for AI requests. Everything is free; the meter explains the daily limit
 * instead of upselling. Values come from the server's last answer, stored on the device.
 */
export function UsageMeter() {
  const t = useTranslations("usage");
  const profile = useActiveProfile();
  const { used, limit } = useAiUsage(profile?.id, DEFAULT_AI_DAILY_LIMIT);
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 100;
  return (
    <section
      aria-labelledby="usage-title"
      className="border-line bg-bg rounded-2xl border-[1.5px] p-3.5"
    >
      <div className="flex justify-between text-sm font-bold">
        <h2 id="usage-title">{t("title")}</h2>
        <span className="text-muted">{t("count", { used, limit })}</span>
      </div>
      <div
        role="progressbar"
        aria-labelledby="usage-title"
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={used}
        className="bg-wash my-2.5 h-2 overflow-hidden rounded-full"
      >
        <div className="bg-primary h-full rounded-full" style={{ width: `${pct}%` }} />
      </div>
      <p className="text-muted text-[12.5px] leading-snug">
        {t("left", { left: Math.max(0, limit - used) })}
      </p>
    </section>
  );
}
