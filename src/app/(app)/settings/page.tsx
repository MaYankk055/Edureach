"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { LanguagePicker } from "@/components/language-picker";
import { useActiveProfile } from "@/components/providers";
import { updateProfile, updateSettings } from "@/lib/profiles/service";
import type { ProfileSettings } from "@/lib/db";
import { useApp } from "@/stores/app";
import { cn } from "@/lib/utils";

function Choice<T extends string | number>({
  legend,
  value,
  options,
  onChange,
}: {
  legend: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label
            key={String(o.value)}
            className={cn(
              "has-[:focus-visible]:outline-focus flex min-h-12 cursor-pointer items-center rounded-lg border-2 px-4 font-semibold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2",
              value === o.value
                ? "border-ink bg-ink text-page"
                : "border-rule-strong bg-page text-ink",
            )}
          >
            <input
              type="radio"
              className="sr-only"
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default function SettingsPage() {
  const t = useTranslations("settings");
  const tl = useTranslations("language");
  const profile = useActiveProfile();
  const session = useApp((s) => s.session);
  if (!profile) return null;
  const s = profile.settings;
  const set = (patch: Partial<ProfileSettings>) => updateSettings(profile.id, patch);

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-3xl font-bold">{t("title")}</h1>

      <section className="flex flex-col gap-3" aria-labelledby="s-lang">
        <h2 id="s-lang" className="text-xl font-bold">
          {tl("change")}
        </h2>
        <LanguagePicker
          value={profile.lang}
          onChange={(lang) => updateProfile(profile.id, { lang })}
        />
      </section>

      <section className="flex flex-col gap-5" aria-labelledby="s-read">
        <h2 id="s-read" className="text-xl font-bold">
          {t("reading")}
        </h2>
        <Choice
          legend={t("textSize")}
          value={s.textScale}
          onChange={(textScale) => set({ textScale })}
          options={[
            { value: 1, label: t("textNormal") },
            { value: 1.15, label: t("textLarge") },
            { value: 1.3, label: t("textLarger") },
          ]}
        />
        <Choice
          legend={t("font")}
          value={s.font}
          onChange={(font) => set({ font })}
          options={[
            { value: "default", label: t("fontDefault") },
            { value: "easy", label: t("fontEasy") },
          ]}
        />
        <label className="flex min-h-12 cursor-pointer items-center gap-3 font-semibold">
          <input
            type="checkbox"
            className="accent-ink size-6"
            checked={s.contrast === "high"}
            onChange={(e) => set({ contrast: e.target.checked ? "high" : "normal" })}
          />
          {t("contrast")}
        </label>
      </section>

      <section className="flex flex-col gap-2" aria-labelledby="s-account">
        <h2 id="s-account" className="text-xl font-bold">
          {t("account")}
        </h2>
        <p>
          {session?.user.email ? t("signedInAs", { email: session.user.email }) : t("guestMode")}
        </p>
      </section>

      <section className="flex flex-col gap-2" aria-labelledby="s-legal">
        <h2 id="s-legal" className="text-xl font-bold">
          {t("legal")}
        </h2>
        <Link href="/privacy" className="text-ink font-semibold underline">
          {t("privacy")}
        </Link>
        <Link href="/terms" className="text-ink font-semibold underline">
          {t("terms")}
        </Link>
      </section>
    </div>
  );
}
