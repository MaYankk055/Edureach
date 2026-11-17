"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { WifiOff } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

/** Served by the service worker when a page that isn't cached is opened offline. */
export default function OfflinePage() {
  const t = useTranslations();
  return (
    <main className="ruled flex flex-1 flex-col">
      <div className="mx-auto flex w-full max-w-md flex-col items-start gap-4 py-12 pr-5 pl-9">
        <WifiOff className="text-kraft size-12" aria-hidden />
        <h1 className="text-3xl font-bold">{t("offline.title")}</h1>
        <p className="text-lg">{t("offline.body")}</p>
        <Link href="/home" className={buttonVariants({ size: "lg" })}>
          {t("nav.home")}
        </Link>
      </div>
    </main>
  );
}
