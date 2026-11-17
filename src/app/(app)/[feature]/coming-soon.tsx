"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Hammer } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

export function ComingSoon({ feature }: { feature: string }) {
  const t = useTranslations();
  const name = t(`nav.${feature}`);
  return (
    <div className="flex flex-col items-start gap-4">
      <Hammer className="text-kraft size-12" aria-hidden />
      <h1 className="text-2xl font-bold">{name}</h1>
      <p className="text-lg">
        <strong className="font-bold">{t("soon.title")}.</strong>{" "}
        {t("soon.body", { feature: name })}
      </p>
      <Link href="/home" className={buttonVariants({ variant: "secondary" })}>
        {t("nav.home")}
      </Link>
    </div>
  );
}
