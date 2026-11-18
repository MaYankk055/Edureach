"use client";

import Link from "next/link";
import { CloudOff, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export function LoadingState() {
  const t = useTranslations("courses");
  return (
    <p role="status" className="text-muted flex items-center justify-center gap-2 py-16">
      <Loader2 aria-hidden className="size-5 animate-spin" />
      {t("loading")}
    </p>
  );
}

export function ErrorState({
  message,
  downloadsLink = false,
}: {
  message?: string;
  downloadsLink?: boolean;
}) {
  const t = useTranslations("courses");
  return (
    <div role="alert" className="flex flex-col items-center gap-3 py-12 text-center">
      <CloudOff aria-hidden className="text-muted size-10" />
      <p className="max-w-sm text-lg">{message ?? t("loadError")}</p>
      <Button variant="outline" onClick={() => window.location.reload()}>
        {t("retry")}
      </Button>
      {downloadsLink ? (
        <Link href="/downloads" className="text-primary-strong font-semibold underline">
          {t("openDownloads")}
        </Link>
      ) : null}
    </div>
  );
}
