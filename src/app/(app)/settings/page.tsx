"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { KeyRound, LogIn, ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { LanguagePicker } from "@/components/language-picker";
import { useActiveProfile } from "@/components/providers";
import { Avatar } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { PinPad } from "@/components/ui/pin-pad";
import type { ProfileSettings } from "@/lib/db";
import { setPin, updateProfile, updateSettings } from "@/lib/profiles/service";
import { markUnlocked } from "@/lib/profiles/unlock";
import { SyncStatus } from "@/components/offline/sync-status";
import { useAccountRole } from "@/lib/use-role";
import { cn } from "@/lib/utils";
import { useApp } from "@/stores/app";

function Segmented<T extends string | number>({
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
      <div className="bg-wash flex flex-wrap gap-1.5 rounded-2xl p-1.5">
        {options.map((o) => (
          <label
            key={String(o.value)}
            className={cn(
              "has-[:focus-visible]:outline-focus flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-xl px-3 font-semibold has-[:focus-visible]:outline-3",
              value === o.value ? "bg-card text-primary-strong shadow-sm" : "text-muted",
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

function Card({ title, children }: { title: string; children: ReactNode }) {
  const id = `s-${title.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <section
      aria-labelledby={id}
      className="border-line bg-card flex flex-col gap-4 rounded-2xl border-[1.5px] p-4 lg:p-5"
    >
      <h2 id={id} className="text-lg font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

export default function SettingsPage() {
  const t = useTranslations();
  const profile = useActiveProfile();
  const session = useApp((s) => s.session);
  const theme = useApp((s) => s.theme);
  const setTheme = useApp((s) => s.setTheme);
  const beta = useApp((s) => s.betaContent);
  const setBeta = useApp((s) => s.setBetaContent);
  const role = useAccountRole();
  const [pinMode, setPinMode] = useState(false);
  const [pin, setPinValue] = useState("");
  if (!profile) return null;
  const s = profile.settings;
  const set = (patch: Partial<ProfileSettings>) => updateSettings(profile.id, patch);

  const savePin = async (value: string) => {
    setPinValue(value);
    if (value.length === 4) {
      await setPin(profile.id, value);
      markUnlocked(profile.id);
      setPinMode(false);
      setPinValue("");
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-3.5 py-5 lg:py-8">
      <h1 className="font-display text-3xl font-bold">{t("settings.title")}</h1>

      <Card title={t("settings.learner")}>
        <div className="flex items-center gap-3">
          <Avatar avatar={profile.avatar} />
          <p className="text-lg font-bold">{profile.nickname}</p>
        </div>
      </Card>

      <Card title={t("settings.language")}>
        <LanguagePicker
          value={profile.lang}
          onChange={(lang) => updateProfile(profile.id, { lang })}
        />
      </Card>

      <Card title={t("settings.reading")}>
        <Segmented
          legend={t("settings.textSize")}
          value={s.textScale}
          onChange={(textScale) => set({ textScale })}
          options={[
            { value: 1, label: "A" },
            { value: 1.15, label: "A+" },
            { value: 1.3, label: "A++" },
          ]}
        />
        <Segmented
          legend={t("settings.font")}
          value={s.font}
          onChange={(font) => set({ font })}
          options={[
            { value: "default", label: t("settings.fontDefault") },
            { value: "easy", label: t("settings.fontEasy") },
          ]}
        />
        <Segmented
          legend={t("settings.theme")}
          value={theme}
          onChange={setTheme}
          options={[
            { value: "system", label: t("settings.themeSystem") },
            { value: "light", label: t("settings.themeLight") },
            { value: "dark", label: t("settings.themeDark") },
          ]}
        />
        <Segmented
          legend={t("settings.contrast")}
          value={s.contrast}
          onChange={(contrast) => set({ contrast })}
          options={[
            { value: "normal", label: t("settings.contrastNormal") },
            { value: "high", label: t("settings.contrastHigh") },
          ]}
        />
      </Card>

      <Card title={t("settings.betaTitle")}>
        <p className="text-muted">{t("settings.betaLead")}</p>
        <Segmented
          legend={t("settings.betaTitle")}
          value={beta ? "on" : "off"}
          onChange={(v) => setBeta(v === "on")}
          options={[
            { value: "off", label: t("settings.betaOff") },
            { value: "on", label: t("settings.betaOn") },
          ]}
        />
      </Card>

      <Card title={t("settings.pin")}>
        {pinMode ? (
          <>
            <PinPad value={pin} onChange={savePin} label={t("onboarding.pinTitle")} />
            <Button variant="ghost" onClick={() => setPinMode(false)}>
              {t("common.cancel")}
            </Button>
          </>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setPinMode(true)}>
              <KeyRound aria-hidden />
              {profile.pin ? t("settings.changePin") : t("settings.addPin")}
            </Button>
            {profile.pin ? (
              <Button variant="ghost" onClick={() => setPin(profile.id, null)}>
                {t("settings.removePin")}
              </Button>
            ) : null}
          </div>
        )}
      </Card>

      <Card title={t("sync.title")}>
        <SyncStatus profile={profile} signedIn={!!session} />
      </Card>

      <Card title={t("settings.account")}>
        <p className="text-muted">
          {session?.user.email
            ? t("settings.signedInAs", { email: session.user.email })
            : t("settings.guestAccount")}
        </p>
        {!session ? (
          <Link href="/login" className={buttonVariants({ variant: "outline" })}>
            <LogIn aria-hidden />
            {t("nav.signIn")}
          </Link>
        ) : null}
        {role === "reviewer" || role === "admin" ? (
          <Link href="/review" className={buttonVariants({ variant: "outline" })}>
            <ShieldCheck aria-hidden />
            {t("settings.reviewContent")}
          </Link>
        ) : null}
      </Card>

      <Card title={t("settings.about")}>
        <div className="flex gap-4 font-semibold">
          <Link href="/privacy" className="text-primary-strong underline">
            {t("nav.privacy")}
          </Link>
          <Link href="/terms" className="text-primary-strong underline">
            {t("nav.terms")}
          </Link>
        </div>
      </Card>
    </div>
  );
}
