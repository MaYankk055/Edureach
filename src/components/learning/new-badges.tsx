"use client";

import { Award } from "lucide-react";
import { useTranslations } from "next-intl";
import { BADGES } from "@/lib/engine";
import type { Locale } from "@/lib/i18n/config";

/** Celebrates badges earned in the session that just ended. */
export function NewBadges({ codes, lang }: { codes: string[]; lang: Locale }) {
  const t = useTranslations("learn");
  if (!codes.length) return null;
  return (
    <ul className="flex flex-wrap justify-center gap-2">
      {codes.map((code) => {
        const b = BADGES.find((x) => x.code === code);
        return (
          <li
            key={code}
            className="bg-accent-soft text-accent-ink inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-bold"
          >
            <Award aria-hidden className="size-4" />
            {t("newBadge", { name: b ? b.name[lang] : code })}
          </li>
        );
      })}
    </ul>
  );
}
