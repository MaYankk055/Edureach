"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { LanguagePicker } from "@/components/language-picker";
import { buttonVariants } from "@/components/ui/button";
import { useApp } from "@/stores/app";

export default function WelcomePage() {
  const t = useTranslations();
  const locale = useApp((s) => s.deviceLocale);
  const setLocale = useApp((s) => s.setDeviceLocale);

  return (
    <main className="ruled flex flex-1 flex-col">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-8 py-10 pr-5 pl-9">
        <header className="flex flex-col gap-2">
          <p className="bg-kraft text-page w-fit rounded-md px-3 py-1 text-lg font-bold">
            EduReach
          </p>
          <h1 className="text-ink-text text-3xl leading-tight font-bold">{t("welcome.tagline")}</h1>
        </header>

        <section aria-labelledby="lang" className="flex flex-col gap-3">
          <h2 id="lang" className="text-lg font-bold">
            {t("language.choose")}
          </h2>
          <LanguagePicker value={locale} onChange={setLocale} />
        </section>

        <div className="mt-auto flex flex-col gap-3">
          <Link href="/onboarding" className={buttonVariants({ size: "full" })}>
            {t("welcome.start")}
          </Link>
          <Link href="/login" className={buttonVariants({ variant: "secondary", size: "full" })}>
            {t("welcome.signIn")}
          </Link>
          <p className="text-muted text-sm">{t("welcome.guestNote")}</p>
        </div>
      </div>
    </main>
  );
}
