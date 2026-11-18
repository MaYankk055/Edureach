"use client";

import Link from "next/link";
import { WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import type { AiMode } from "@/lib/ai/client";

/** Explains why a tool is using its offline version. */
export function ModeBanner({ mode, limitHit = false }: { mode: AiMode; limitHit?: boolean }) {
  const t = useTranslations("ai");
  const text =
    mode === "offline"
      ? t("modeOffline")
      : mode === "guest"
        ? t("modeGuest")
        : mode === "consent"
          ? t("modeConsent")
          : limitHit
            ? t("limitReached")
            : null;
  if (!text) return null;
  return (
    <p
      role="status"
      className="bg-accent-soft text-accent-ink flex gap-2 rounded-xl p-3 text-sm font-semibold"
    >
      <WifiOff aria-hidden className="size-5 shrink-0" />
      <span>
        {text}
        {mode === "guest" ? (
          <>
            {" "}
            <Link href="/login" className="underline">
              {t("signIn")}
            </Link>
          </>
        ) : null}
      </span>
    </p>
  );
}
