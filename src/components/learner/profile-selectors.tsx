"use client";

import type { ReactNode } from "react";
import { ChevronDown, GraduationCap, Landmark, Languages } from "lucide-react";
import { useTranslations } from "next-intl";
import type { BoardCode, LocalProfile } from "@/lib/db";
import { LOCALES, LOCALE_NAMES, isLocale } from "@/lib/i18n/config";
import { updateProfile } from "@/lib/profiles/service";
import { cn } from "@/lib/utils";

export const GRADES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
export const BOARDS: BoardCode[] = ["CBSE", "GSEB", "OTHER"];

/** Class / Board / Language selectors that edit the active learner's profile directly. */
export function ProfileSelectors({
  profile,
  className,
}: {
  profile: LocalProfile;
  className?: string;
}) {
  const t = useTranslations();
  return (
    <div className={cn("grid w-full grid-cols-1 gap-3 sm:grid-cols-2", className)}>
      <Select
        icon={<GraduationCap />}
        label={t("home.class")}
        value={String(profile.gradeLevel ?? "")}
        onChange={(v) => updateProfile(profile.id, { gradeLevel: Number(v) })}
      >
        {GRADES.map((g) => (
          <option key={g} value={g}>
            {g === 0 ? t("onboarding.foundation") : String(g)}
          </option>
        ))}
      </Select>
      <Select
        icon={<Landmark />}
        label={t("home.board")}
        value={profile.board ?? ""}
        onChange={(v) => updateProfile(profile.id, { board: v as BoardCode })}
      >
        {BOARDS.map((b) => (
          <option key={b} value={b}>
            {t(`onboarding.board${b}`)}
          </option>
        ))}
      </Select>
      <Select
        icon={<Languages />}
        label={t("home.language")}
        value={profile.lang}
        className="sm:col-span-2"
        onChange={(v) => {
          if (isLocale(v)) void updateProfile(profile.id, { lang: v });
        }}
      >
        {LOCALES.map((l) => (
          <option key={l} value={l} lang={l}>
            {LOCALE_NAMES[l]}
          </option>
        ))}
      </Select>
    </div>
  );
}

/** Native <select> styled as a pill: accessible and light on low-end phones. */
function Select({
  icon,
  label,
  value,
  onChange,
  children,
  className,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "focus-field border-line bg-card focus-within:border-primary hover:border-primary/60 relative flex min-h-13 cursor-pointer items-center gap-2.5 rounded-2xl border-[1.5px] px-4 transition-colors",
        className,
      )}
    >
      <span className="text-muted [&_svg]:size-5" aria-hidden>
        {icon}
      </span>
      <span className="text-muted shrink-0 text-[0.9375rem]">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="text-ink min-w-0 flex-1 cursor-pointer appearance-none truncate bg-transparent py-3 pr-7 text-[1.0625rem] font-bold outline-none"
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden
        className="text-muted pointer-events-none absolute right-4 size-4.5"
      />
    </label>
  );
}
