"use client";

import Link from "next/link";
import { WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button";

/** Shown by the service worker when a page that was never cached is opened offline. */
export default function OfflinePage() {
  const t = useTranslations();
  return (
    <main className="bg-bg flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <span className="bg-accent-soft text-accent-ink grid size-20 place-items-center rounded-3xl">
        <WifiOff aria-hidden className="size-10" />
      </span>
      <h1 className="font-display text-3xl font-bold">{t("offline.title")}</h1>
      <p className="text-muted max-w-md text-lg">{t("offline.body")}</p>
      <Link href="/" className={buttonVariants({ size: "lg" })}>
        {t("nav.home")}
      </Link>
    </main>
  );
}
