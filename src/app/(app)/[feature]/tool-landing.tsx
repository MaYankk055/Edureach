"use client";

import { Construction, MessagesSquare, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActiveProfile } from "@/components/providers";
import { ProfileSelectors } from "@/components/learner/profile-selectors";
import { QuickActions } from "@/components/learner/quick-actions";
import { SLUG_TO_NAV_KEY, type ComingSoonSlug } from "@/components/shell/nav-items";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";

/**
 * Landing view for tools that keep a conversation history (Tutor, Homework, Photo).
 * Desktop shows the history column like the final tool will; the tool itself is Phase 4.
 */
export function ToolLanding({ slug }: { slug: ComingSoonSlug }) {
  const t = useTranslations();
  const profile = useActiveProfile();
  if (!profile) return null;
  const toolName = t(`nav.${SLUG_TO_NAV_KEY[slug]}`);

  return (
    <div className="flex flex-1">
      <section
        aria-label={toolName}
        className="border-line bg-wash hidden w-[300px] shrink-0 flex-col gap-3 border-r-[1.5px] p-4 lg:flex"
      >
        <Button block disabled>
          <Plus aria-hidden />
          {t("tool.newQuestion")}
        </Button>
        <div className="text-muted flex flex-1 flex-col items-center justify-center gap-3 px-4 text-center text-sm">
          <MessagesSquare aria-hidden className="size-10 opacity-60" />
          {t("tool.historyEmpty")}
        </div>
      </section>

      <div className="mx-auto flex w-full max-w-[860px] flex-col items-center gap-5 px-3.5 py-6 text-center lg:justify-center lg:px-8">
        <Avatar avatar={profile.avatar} size="lg" className="ring-accent ring-[3px]" />
        <h1 className="font-display text-[30px] leading-tight font-bold lg:text-[40px]">
          {t("home.greeting", { name: profile.nickname })}
        </h1>
        <p className="text-muted max-w-xl text-[15px] lg:text-[17px]">{t("home.tutorLead")}</p>
        <p
          role="status"
          className="bg-accent-soft text-accent-ink flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold"
        >
          <Construction aria-hidden className="size-4.5" />
          {t("tool.notYet", { tool: toolName })}
        </p>
        <ProfileSelectors profile={profile} className="max-w-[640px] text-left" />
        <QuickActions className="w-full text-left" />
      </div>
    </div>
  );
}
