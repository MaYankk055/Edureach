"use client";

import { useEffect, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  GraduationCap,
  HeartHandshake,
  School,
} from "lucide-react";
import { LanguagePicker } from "@/components/language-picker";
import { BOARDS, GRADES } from "@/components/learner/profile-selectors";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Choice } from "@/components/ui/choice";
import { Field } from "@/components/ui/field";
import { LogoMark } from "@/components/ui/logo";
import { PinPad } from "@/components/ui/pin-pad";
import { db, type BoardCode, type LocalProfile } from "@/lib/db";
import type { Locale } from "@/lib/i18n/config";
import {
  nextStep,
  onboardingSteps,
  SAVE_AFTER_LOGIN,
  type OnboardingStep,
} from "@/lib/profiles/flow";
import {
  AVATARS,
  createLocalProfile,
  JOIN_CODE_RE,
  normaliseJoinCode,
  saveProfileWithConsent,
} from "@/lib/profiles/service";
import { markUnlocked } from "@/lib/profiles/unlock";
import { getSupabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { useApp } from "@/stores/app";

interface Draft {
  nickname: string;
  avatar: string;
  gradeLevel: number | null;
  board: BoardCode | null;
  pin: string | null;
  classCode: string | null;
}

const noop = () => () => {};

export function Onboarding() {
  const t = useTranslations();
  const router = useRouter();
  // Read the query string directly (not useSearchParams) so the first step is prerendered into
  // the HTML and shows before any JavaScript runs (Phase 7: first paint 3.5 s → under 2 s).
  const saveId = useSyncExternalStore(
    noop,
    () =>
      new URLSearchParams(location.search).get("step") === "save"
        ? (new URLSearchParams(location.search).get("profile") ?? "")
        : null,
    () => null,
  );
  const session = useApp((s) => s.session);
  const authReady = useApp((s) => s.authReady);
  const deviceLocale = useApp((s) => s.deviceLocale);
  const setDeviceLocale = useApp((s) => s.setDeviceLocale);
  const pendingClassCode = useApp((s) => s.pendingClassCode);
  const setPendingClassCode = useApp((s) => s.setPendingClassCode);
  const setActiveProfile = useApp((s) => s.setActiveProfile);

  // The language step is always first; the "save to account" flow (?step=save) jumps to consent.
  const [step, setStep] = useState<OnboardingStep | null>("language");
  const [history, setHistory] = useState<OnboardingStep[]>([]);
  const [draft, setDraft] = useState<Draft>({
    nickname: "",
    avatar: "sun",
    gradeLevel: null,
    board: null,
    pin: null,
    classCode: null,
  });
  const [consentFor, setConsentFor] = useState<LocalProfile | null>(null);

  const steps = onboardingSteps({ signedIn: !!session, hasClassCode: !!pendingClassCode });

  // "Save this learner to my account": once auth state is known, go to the consent step.
  const [saveHandled, setSaveHandled] = useState(false);
  useEffect(() => {
    if (!authReady || saveId === null || saveHandled) return;
    (async () => {
      {
        const id = saveId;
        const p = id ? await db().profiles.get(id) : undefined;
        if (!p) return router.replace("/home");
        if (!session) {
          localStorage.setItem(SAVE_AFTER_LOGIN, p.id);
          return router.replace("/login");
        }
        localStorage.removeItem(SAVE_AFTER_LOGIN);
        setConsentFor(p);
        setSaveHandled(true);
        setStep("consent");
      }
    })();
  }, [authReady, session, saveId, saveHandled, router]);

  const go = (from: OnboardingStep) => {
    const next = nextStep(steps, from);
    if (!next) return router.replace("/home");
    setHistory((h) => [...h, from]);
    setStep(next);
  };
  const back = () => {
    const prev = history.at(-1);
    if (!prev) return router.back();
    setHistory((h) => h.slice(0, -1));
    setStep(prev);
  };

  /** Teacher or parent account (allowed once, from a new student account). */
  const chooseRole = async (role: "teacher" | "parent") => {
    const supabase = getSupabase();
    if (!supabase || !session) return false;
    const { error } = await supabase.from("users").update({ role }).eq("id", session.user.id);
    return !error;
  };

  /** Create the learner on this device (it reaches the server only after consent). */
  const createProfile = async (d: Draft) => {
    const profile = await createLocalProfile({
      ...d,
      classCode: d.classCode ?? pendingClassCode,
      lang: deviceLocale,
      accountId: null,
    });
    setPendingClassCode(null);
    setActiveProfile(profile.id);
    markUnlocked(profile.id);
    setConsentFor(profile);
    return profile;
  };

  // The profile is created after the last data step (pin or class).
  const lastDataStep: OnboardingStep = steps.includes("class") ? "class" : "pin";
  const finishData = async (d: Draft, from: OnboardingStep) => {
    if (from === lastDataStep) await createProfile(d);
    go(from);
  };

  if (!step || (saveId !== null && !saveHandled))
    return <div className="bg-bg flex-1" aria-busy="true" />;

  const progressSteps: OnboardingStep[] = steps.filter((s) => s !== "consent");
  const idx = progressSteps.indexOf(step);

  return (
    <main className="bg-bg flex flex-1 flex-col">
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-4 py-5">
        <div className="flex min-h-12 items-center justify-between">
          {step !== "consent" ? (
            <button
              type="button"
              onClick={back}
              className="text-primary-strong hover:bg-primary-soft flex min-h-12 items-center gap-1.5 rounded-xl px-2 font-semibold"
            >
              <ArrowLeft aria-hidden className="size-5" />
              {t("common.back")}
            </button>
          ) : (
            <LogoMark className="size-9" />
          )}
          {idx >= 0 ? (
            <div className="flex items-center gap-3">
              <span className="text-muted text-sm">
                {t("onboarding.stepOf", { step: idx + 1, total: progressSteps.length })}
              </span>
              <span aria-hidden className="bg-wash h-2 w-20 overflow-hidden rounded-full">
                <span
                  className="bg-primary block h-full rounded-full"
                  style={{ width: `${((idx + 1) / progressSteps.length) * 100}%` }}
                />
              </span>
            </div>
          ) : null}
        </div>

        {step === "language" ? (
          <Section title={t("onboarding.languageTitle")}>
            <LanguagePicker
              size="lg"
              value={deviceLocale}
              onChange={(l: Locale) => setDeviceLocale(l)}
            />
            <NextButton onClick={() => go("language")} />
          </Section>
        ) : null}

        {step === "role" ? (
          <Section title={t("onboarding.roleTitle")}>
            <div className="flex flex-col gap-3">
              <Choice
                icon={
                  <RoleIcon>
                    <GraduationCap />
                  </RoleIcon>
                }
                title={t("onboarding.roleStudent")}
                hint={t("onboarding.roleStudentHint")}
                onClick={() => go("role")}
              />
              <Choice
                icon={
                  <RoleIcon>
                    <School />
                  </RoleIcon>
                }
                title={t("onboarding.roleTeacher")}
                hint={t("onboarding.roleTeacherHint")}
                onClick={async () => {
                  // Teachers don't need a learner profile; they go to their classes.
                  if (await chooseRole("teacher")) router.replace("/teach");
                  else go("role");
                }}
              />
              <Choice
                icon={
                  <RoleIcon>
                    <HeartHandshake />
                  </RoleIcon>
                }
                title={t("onboarding.roleParent")}
                hint={t("onboarding.roleParentHint")}
                onClick={async () => {
                  await chooseRole("parent");
                  go("role");
                }}
              />
            </div>
          </Section>
        ) : null}

        {step === "name" ? (
          <NameStep
            value={draft.nickname}
            onNext={(nickname) => {
              setDraft((d) => ({ ...d, nickname }));
              go("name");
            }}
          />
        ) : null}

        {step === "avatar" ? (
          <Section title={t("onboarding.avatarTitle")}>
            <div
              role="radiogroup"
              aria-label={t("onboarding.avatarTitle")}
              className="grid grid-cols-4 gap-3"
            >
              {AVATARS.map((a) => (
                <button
                  key={a}
                  type="button"
                  role="radio"
                  aria-checked={draft.avatar === a}
                  aria-label={t(`avatars.${a}`)}
                  onClick={() => {
                    setDraft((d) => ({ ...d, avatar: a }));
                    go("avatar");
                  }}
                  className={cn(
                    "bg-card grid aspect-square place-items-center rounded-2xl border-[1.5px]",
                    draft.avatar === a ? "border-primary ring-primary ring-2" : "border-line",
                  )}
                >
                  <Avatar avatar={a} size="md" />
                </button>
              ))}
            </div>
          </Section>
        ) : null}

        {step === "grade" ? (
          <Section title={t("onboarding.gradeTitle")}>
            <div
              role="radiogroup"
              aria-label={t("onboarding.gradeTitle")}
              className="grid grid-cols-3 gap-2.5 sm:grid-cols-4"
            >
              {GRADES.map((g) => (
                <button
                  key={g}
                  type="button"
                  role="radio"
                  aria-checked={draft.gradeLevel === g}
                  onClick={() => {
                    setDraft((d) => ({ ...d, gradeLevel: g }));
                    go("grade");
                  }}
                  className={cn(
                    "bg-card flex min-h-16 flex-col items-center justify-center rounded-2xl border-[1.5px] px-2 font-bold",
                    g === 0 && "col-span-3 flex-row gap-3 sm:col-span-4",
                    draft.gradeLevel === g
                      ? "border-primary bg-primary-soft text-primary-strong"
                      : "border-line hover:border-primary/50",
                  )}
                >
                  {g === 0 ? (
                    <>
                      <BookOpenCheck aria-hidden className="text-primary size-6" />
                      <span className="flex flex-col text-left">
                        <span className="text-[17px]">{t("onboarding.foundation")}</span>
                        <span className="text-muted text-sm font-normal">
                          {t("onboarding.foundationHint")}
                        </span>
                      </span>
                    </>
                  ) : (
                    <span className="text-[17px]">{t("onboarding.gradeN", { n: g })}</span>
                  )}
                </button>
              ))}
            </div>
          </Section>
        ) : null}

        {step === "board" ? (
          <Section title={t("onboarding.boardTitle")}>
            <div className="flex flex-col gap-3">
              {BOARDS.map((b) => (
                <Choice
                  key={b}
                  selected={draft.board === b}
                  title={t(`onboarding.board${b}`)}
                  onClick={() => {
                    setDraft((d) => ({ ...d, board: b }));
                    go("board");
                  }}
                />
              ))}
            </div>
            <p className="text-muted">{t("onboarding.boardNotSure")}</p>
          </Section>
        ) : null}

        {step === "pin" ? (
          <PinStep
            onDone={(pin) => {
              const d = { ...draft, pin };
              setDraft(d);
              void finishData(d, "pin");
            }}
          />
        ) : null}

        {step === "class" ? (
          <ClassStep
            onDone={(classCode) => {
              const d = { ...draft, classCode };
              setDraft(d);
              void finishData(d, "class");
            }}
          />
        ) : null}

        {step === "consent" && consentFor ? (
          <ConsentStep
            profile={consentFor}
            onDone={() => {
              setActiveProfile(consentFor.id);
              markUnlocked(consentFor.id);
              router.replace("/home");
            }}
          />
        ) : null}
      </div>
    </main>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-5" aria-labelledby="step-title">
      <h1 id="step-title" className="font-display text-[28px] leading-tight font-bold">
        {title}
      </h1>
      {children}
    </section>
  );
}

function RoleIcon({ children }: { children: ReactNode }) {
  return (
    <span className="bg-primary-soft text-primary grid size-12 shrink-0 place-items-center rounded-xl [&_svg]:size-6">
      {children}
    </span>
  );
}

function NextButton(props: { onClick?: () => void; disabled?: boolean; type?: "submit" }) {
  const t = useTranslations("common");
  return (
    <Button size="lg" block {...props}>
      {t("next")}
      <ArrowRight aria-hidden />
    </Button>
  );
}

function NameStep({ value, onNext }: { value: string; onNext: (name: string) => void }) {
  const t = useTranslations("onboarding");
  const [name, setName] = useState(value);
  const trimmed = name.trim();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (trimmed) onNext(trimmed);
  };
  return (
    <Section title={t("nameTitle")}>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <Field
          label={t("nameLabel")}
          hint={t("nameHint")}
          value={name}
          maxLength={40}
          autoComplete="given-name"
          autoFocus
          onChange={(e) => setName(e.target.value)}
        />
        <NextButton type="submit" disabled={!trimmed} />
      </form>
    </Section>
  );
}

function PinStep({ onDone }: { onDone: (pin: string | null) => void }) {
  const t = useTranslations("onboarding");
  const [first, setFirst] = useState<string | null>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState(false);

  const change = (v: string) => {
    setValue(v);
    setError(false);
    if (v.length < 4) return;
    if (first === null) {
      setFirst(v);
      setValue("");
    } else if (v === first) {
      onDone(v);
    } else {
      setFirst(null);
      setValue("");
      setError(true);
    }
  };

  return (
    <Section title={first === null ? t("pinTitle") : t("pinConfirm")}>
      <p className="text-muted -mt-2">{t("pinBody")}</p>
      {error ? (
        <p role="alert" className="text-danger font-semibold">
          {t("pinMismatch")}
        </p>
      ) : null}
      <PinPad value={value} onChange={change} label={t("pinTitle")} />
      <Button variant="ghost" onClick={() => onDone(null)}>
        {t("pinSkip")}
      </Button>
    </Section>
  );
}

function ClassStep({ onDone }: { onDone: (code: string | null) => void }) {
  const t = useTranslations();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const c = normaliseJoinCode(code);
    if (!JOIN_CODE_RE.test(c)) return setError(t("login.classCodeInvalid"));
    onDone(c);
  };
  return (
    <Section title={t("onboarding.classTitle")}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field
          label={t("login.classCode")}
          hint={t("login.classCodeHint")}
          icon={<School />}
          placeholder="EDU123"
          autoCapitalize="characters"
          maxLength={8}
          value={code}
          error={error}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase());
            setError(null);
          }}
        />
        <NextButton type="submit" disabled={!code.trim()} />
        <Button variant="ghost" onClick={() => onDone(null)}>
          {t("onboarding.classSkip")}
        </Button>
      </form>
    </Section>
  );
}

function ConsentStep({ profile, onDone }: { profile: LocalProfile; onDone: () => void }) {
  const t = useTranslations("onboarding");
  const tn = useTranslations("nav");
  const session = useApp((s) => s.session);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const agree = async () => {
    const supabase = getSupabase();
    if (!supabase || !session) return onDone();
    setBusy(true);
    const res = await saveProfileWithConsent(supabase, profile.id, session.user.id);
    setBusy(false);
    if (res.ok) onDone();
    else setError(true);
  };

  return (
    <Section title={t("consentTitle")}>
      <div className="border-line bg-card flex items-center gap-3 rounded-2xl border-[1.5px] p-3.5">
        <Avatar avatar={profile.avatar} />
        <span className="text-lg font-bold">{profile.nickname}</span>
      </div>
      <p className="leading-relaxed">{t("consentBody", { name: profile.nickname })}</p>
      <label className="border-line bg-card has-[:checked]:border-primary flex cursor-pointer items-start gap-3 rounded-2xl border-[1.5px] p-4">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => setChecked(e.target.checked)}
          className="accent-primary mt-1 size-6 shrink-0"
        />
        <span>{t("consentCheck", { name: profile.nickname })}</span>
      </label>
      <a
        href="/privacy"
        target="_blank"
        className="text-primary-strong -mt-2 w-fit font-semibold underline"
      >
        {tn("privacy")}
      </a>
      {error ? (
        <p role="alert" className="bg-danger-soft text-danger rounded-xl p-3 font-semibold">
          {t("consentError")}
        </p>
      ) : null}
      <Button size="lg" block disabled={!checked || busy} onClick={agree}>
        {t("consentAgree")}
      </Button>
      <Button variant="ghost" onClick={onDone}>
        {t("consentLater")}
      </Button>
    </Section>
  );
}
