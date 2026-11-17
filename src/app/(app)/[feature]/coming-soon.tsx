"use client";

import { Construction } from "lucide-react";
import { useTranslations } from "next-intl";
import { SLUG_TO_NAV_KEY, type ComingSoonSlug } from "@/components/shell/nav-items";

export function ComingSoon({ slug }: { slug: ComingSoonSlug }) {
  const t = useTranslations();
  const name = t(`nav.${SLUG_TO_NAV_KEY[slug]}`);
  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-4 px-6 py-12 text-center">
      <span className="bg-accent-soft text-accent-ink grid size-20 place-items-center rounded-3xl">
        <Construction aria-hidden className="size-10" />
      </span>
      <h1 className="font-display text-3xl font-bold">{t("tool.notYet", { tool: name })}</h1>
      <p className="text-muted text-lg">{t("tool.notYetBody")}</p>
    </div>
  );
}
