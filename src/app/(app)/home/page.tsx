"use client";

import Link from "next/link";
import { CloudUpload } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActiveProfile } from "@/components/providers";
import { ProfileSelectors } from "@/components/learner/profile-selectors";
import { QuickActions } from "@/components/learner/quick-actions";
import { Avatar } from "@/components/ui/avatar";

export default function HomePage() {
  const t = useTranslations("home");
  const profile = useActiveProfile();
  if (!profile) return null;

  return (
    <div className="mx-auto flex w-full max-w-[860px] flex-col gap-6 px-3.5 py-5 lg:px-8 lg:py-10">
      <section className="flex items-center gap-4">
        <Avatar avatar={profile.avatar} size="md" className="lg:size-20 lg:[&_svg]:size-10" />
        <div>
          <h1 className="font-display text-[28px] leading-tight font-bold lg:text-[40px]">
            {t("greeting", { name: profile.nickname })}
          </h1>
          <p className="text-muted text-[15px] lg:text-[17px]">{t("lead")}</p>
        </div>
      </section>

      <ProfileSelectors profile={profile} />
      <QuickActions />

      {profile.consent !== "granted" ? (
        <Link
          href={`/onboarding?step=save&profile=${profile.id}`}
          className="border-primary bg-primary-soft text-ink flex items-start gap-3 rounded-2xl border-[1.5px] border-dashed p-4"
        >
          <CloudUpload aria-hidden className="text-primary mt-0.5 size-7 shrink-0" />
          <span>
            <span className="block font-bold">{t("saveTitle")}</span>
            <span className="text-muted block text-sm">{t("saveBody")}</span>
          </span>
        </Link>
      ) : null}
    </div>
  );
}
