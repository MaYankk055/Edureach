"use client";

import { useTranslations } from "next-intl";
import { AvatarIcon } from "@/components/ui/avatar";
import type { LocalProfile } from "@/lib/db";
import { cn } from "@/lib/utils";

/**
 * The notebook name label: the one bold element in the design. Mirrors the white label
 * children stick on their brown-paper notebook covers ("Name / Class / Subject").
 */
export function NameSlip({
  profile,
  className,
  compact,
}: {
  profile: Pick<LocalProfile, "nickname" | "avatar" | "gradeLevel" | "board">;
  className?: string;
  compact?: boolean;
}) {
  const t = useTranslations();
  const grade =
    profile.gradeLevel === null
      ? "—"
      : profile.gradeLevel === 0
        ? t("onboarding.foundation")
        : String(profile.gradeLevel);
  const board = profile.board ? t(`onboarding.board${profile.board}`) : "—";

  const row = (label: string, value: string, big = false) => (
    <div className="flex items-baseline gap-2">
      <dt className="text-muted w-16 shrink-0 text-sm">{label}</dt>
      <dd
        className={cn(
          "border-rule-strong text-ink min-w-0 flex-1 truncate border-b-2 border-dotted pb-0.5 font-bold",
          big ? "text-2xl" : "text-lg",
        )}
      >
        {value}
      </dd>
    </div>
  );

  return (
    <div
      className={cn("border-ink bg-label relative rounded-[1.25rem] border-[3px] p-1.5", className)}
    >
      <div className="border-ink/40 flex gap-3 rounded-[0.9rem] border-2 px-4 py-3">
        <AvatarIcon name={profile.avatar} className={compact ? "size-9" : "size-12"} />
        <dl className="flex min-w-0 flex-1 flex-col gap-1.5">
          {row(t("home.slipName"), profile.nickname, true)}
          {compact ? null : row(t("home.slipClass"), grade)}
          {compact ? null : row(t("home.slipBoard"), board)}
        </dl>
      </div>
    </div>
  );
}
