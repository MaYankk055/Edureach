"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronLeft, GraduationCap, School } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { AvatarIcon } from "@/components/ui/avatar";
import { PinPad } from "@/components/ui/pin-pad";
import { NameSlip } from "@/components/name-slip";
import { db, type BoardCode, type LocalProfile } from "@/lib/db";
import {
  AVATARS,
  createLocalProfile,
  JOIN_CODE_RE,
  normaliseJoinCode,
  saveProfileWithConsent,
} from "@/lib/profiles/service";
import { markUnlocked } from "@/lib/profiles/unlock";
import { getSupabase } from "@/lib/supabase/client";
import { useApp } from "@/stores/app";
import { cn } from "@/lib/utils";

/** localStorage key: guest profile to save once the guardian has signed in. */
const SAVE_AFTER_LOGIN = "edureach-save-after-login";
const BOARDS: BoardCode[] = ["CBSE", "GSEB", "OTHER"];
const GRADES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

type Step = "who" | "name" | "avatar" | "grade" | "board" | "pin" | "class" | "consent" | "teacher";

interface Draft {
  nickname: string;
  avatar: string;
  gradeLevel: number | null;
  board: BoardCode | null;
  pin: string | null;
  classCode: string | null;
}

export function Onboarding() {
  const t = useTranslations();
  const router = useRouter();
  const params = useSearchParams();
  const session = useApp((s) => s.session);
  const authReady = useApp((s) => s.authReady);
  const deviceLocale = useApp((s) => s.deviceLocale);
  const setActiveProfile = useApp((s) => s.setActiveProfile);

  const [step, setStep] = useState<Step | null>(null);
  const [history, setHistory] = useState<Step[]>([]);
  const [draft, setDraft] = useState<Draft>({
    nickname: "",
    avatar: "sun",
    gradeLevel: null,
    board: null,
    pin: null,
    classCode: null,
  });
  const [consentFor, setConsentFor] = useState<LocalProfile | null>(null);

  // Decide where to start. Runs once auth state is known.
  useEffect(() => {
    if (!authReady || step !== null) return;
    (async () => {
      const mode = params.get("step");
      if (mode === "save") {
        const id = params.get("profile");
        const p = id ? await db().profiles.get(id) : undefined;
        if (!p) return router.replace("/home");
        if (!session) {
          localStorage.setItem(SAVE_AFTER_LOGIN, p.id);
          return router.replace("/login");
        }
        setConsentFor(p);
        return setStep("consent");
      }
      if (mode === "account" && session) {
        const pendingId = localStorage.getItem(SAVE_AFTER_LOGIN);
        localStorage.removeItem(SAVE_AFTER_LOGIN);
        const pending = pendingId ? await db().profiles.get(pendingId) : undefined;
        if (pending) {
          setConsentFor(pending);
          return setStep("consent");
        }
        const mine = await db().profiles.where("accountId").equals(session.user.id).count();
        if (mine > 0) return router.replace("/profiles");
        return setStep("who");
      }
      setStep(session ? "who" : "name");
    })();
  }, [authReady, session, params, router, step]);

  const go = (next: Step) => {
    if (step) setHistory((h) => [...h, step]);
    setStep(next);
  };
  const back = () => {
    const prev = history.at(-1);
    if (!prev) return router.back();
    setHistory((h) => h.slice(0, -1));
    setStep(prev);
  };

  const finishLocal = async (d: Draft) => {
    const profile = await createLocalProfile({
      ...d,
      lang: deviceLocale,
      accountId: null, // stays local until consent
    });
    setActiveProfile(profile.id);
    markUnlocked(profile.id);
    if (session) {
      setConsentFor(profile);
      go("consent");
    } else {
      router.replace("/home");
    }
  };

  if (!step) return <div className="ruled flex-1" aria-busy="true" />;

  const studentSteps: Step[] = ["name", "avatar", "grade", "board", "pin", "class"];
  const idx = studentSteps.indexOf(step);

  return (
    <main className="ruled flex flex-1 flex-col">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 py-6 pr-5 pl-9">
        <div className="flex items-center justify-between">
          {step !== "consent" ? (
            <button
              type="button"
              onClick={back}
              className="text-ink focus-visible:outline-focus flex min-h-12 items-center gap-1 font-semibold focus-visible:outline-3"
            >
              <ChevronLeft className="size-5" aria-hidden />
              {t("common.back")}
            </button>
          ) : (
            <span />
          )}
          {idx >= 0 ? (
            <span className="text-muted text-sm">
              {t("common.stepOf", { step: idx + 1, total: studentSteps.length })}
            </span>
          ) : null}
        </div>

        {step === "who" ? (
          <WhoStep
            onStudent={() => go("name")}
            onTeacher={async () => {
              const supabase = getSupabase();
              if (supabase && session) {
                await supabase.from("users").update({ role: "teacher" }).eq("id", session.user.id);
              }
              go("teacher");
            }}
          />
        ) : null}

        {step === "teacher" ? (
          <Section title={t("onboarding.whoTeacher")}>
            <p className="text-lg">{t("onboarding.teacherNote")}</p>
            <Button size="full" onClick={() => go("name")}>
              {t("profiles.add")}
            </Button>
          </Section>
        ) : null}

        {step === "name" ? (
          <NameStep
            value={draft.nickname}
            onNext={(nickname) => {
              setDraft((d) => ({ ...d, nickname }));
              go("avatar");
            }}
          />
        ) : null}

        {step === "avatar" ? (
          <Section title={t("onboarding.avatarTitle")}>
            <div
              className="grid grid-cols-4 gap-3"
              role="radiogroup"
              aria-label={t("onboarding.avatarTitle")}
            >
              {AVATARS.map((a) => (
                <button
                  key={a}
                  type="button"
                  role="radio"
                  aria-checked={draft.avatar === a}
                  aria-label={t("a11y.avatar", { name: a })}
                  onClick={() => {
                    setDraft((d) => ({ ...d, avatar: a }));
                    go("grade");
                  }}
                  className={cn(
                    "bg-label focus-visible:outline-focus flex aspect-square items-center justify-center rounded-xl border-2 focus-visible:outline-3 focus-visible:outline-offset-2",
                    draft.avatar === a ? "border-ink ring-ink ring-2" : "border-rule-strong",
                  )}
                >
                  <AvatarIcon name={a} className="size-10" />
                </button>
              ))}
            </div>
          </Section>
        ) : null}

        {step === "grade" ? (
          <Section title={t("onboarding.gradeTitle")}>
            <div
              className="grid grid-cols-3 gap-3"
              role="radiogroup"
              aria-label={t("onboarding.gradeTitle")}
            >
              {GRADES.map((g) => (
                <button
                  key={g}
                  type="button"
                  role="radio"
                  aria-checked={draft.gradeLevel === g}
                  onClick={() => {
                    setDraft((d) => ({ ...d, gradeLevel: g }));
                    go("board");
                  }}
                  className={cn(
                    "bg-page text-ink focus-visible:outline-focus flex min-h-16 flex-col items-center justify-center rounded-xl border-2 px-1 font-bold focus-visible:outline-3 focus-visible:outline-offset-2",
                    g === 0 && "col-span-3",
                    draft.gradeLevel === g ? "border-ink bg-rule-soft" : "border-rule-strong",
                  )}
                >
                  {g === 0 ? (
                    <>
                      <span className="text-lg">{t("onboarding.foundation")}</span>
                      <span className="text-muted text-sm font-normal">
                        {t("onboarding.foundationHint")}
                      </span>
                    </>
                  ) : (
                    <span className="text-lg">{t("onboarding.grade", { n: g })}</span>
                  )}
                </button>
              ))}
            </div>
          </Section>
        ) : null}

        {step === "board" ? (
          <Section title={t("onboarding.boardTitle")}>
            <p className="text-muted">{t("onboarding.boardHint")}</p>
            <div
              className="flex flex-col gap-3"
              role="radiogroup"
              aria-label={t("onboarding.boardTitle")}
            >
              {BOARDS.map((b) => (
                <button
                  key={b}
                  type="button"
                  role="radio"
                  aria-checked={draft.board === b}
                  onClick={() => {
                    setDraft((d) => ({ ...d, board: b }));
                    go("pin");
                  }}
                  className={cn(
                    "bg-page text-ink focus-visible:outline-focus min-h-14 rounded-xl border-2 px-4 text-left text-lg font-bold focus-visible:outline-3 focus-visible:outline-offset-2",
                    draft.board === b ? "border-ink bg-rule-soft" : "border-rule-strong",
                  )}
                >
                  {t(`onboarding.board${b}`)}
                </button>
              ))}
            </div>
          </Section>
        ) : null}

        {step === "pin" ? (
          <PinStep
            onDone={(pin) => {
              setDraft((d) => ({ ...d, pin }));
              go("class");
            }}
          />
        ) : null}

        {step === "class" ? (
          <ClassStep
            signedIn={!!session}
            onDone={(classCode) => {
              const d = { ...draft, classCode };
              setDraft(d);
              void finishLocal(d);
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
    <section className="flex flex-col gap-4" aria-labelledby="step-title">
      <h1 id="step-title" className="text-2xl font-bold">
        {title}
      </h1>
      {children}
    </section>
  );
}

function WhoStep({ onStudent, onTeacher }: { onStudent: () => void; onTeacher: () => void }) {
  const t = useTranslations("onboarding");
  const option = (icon: ReactNode, title: string, hint: string, onClick: () => void) => (
    <button
      type="button"
      onClick={onClick}
      className="border-ink bg-page focus-visible:outline-focus flex min-h-20 items-center gap-4 rounded-xl border-2 px-4 text-left focus-visible:outline-3 focus-visible:outline-offset-2"
    >
      {icon}
      <span>
        <span className="text-ink block text-lg font-bold">{title}</span>
        <span className="text-muted block text-sm">{hint}</span>
      </span>
    </button>
  );
  return (
    <Section title={t("whoTitle")}>
      {option(
        <GraduationCap className="text-ink size-9" aria-hidden />,
        t("whoStudent"),
        t("whoStudentHint"),
        onStudent,
      )}
      {option(
        <School className="text-ink size-9" aria-hidden />,
        t("whoTeacher"),
        t("whoTeacherHint"),
        onTeacher,
      )}
    </Section>
  );
}

function NameStep({ value, onNext }: { value: string; onNext: (v: string) => void }) {
  const t = useTranslations();
  const [name, setName] = useState(value);
  const valid = name.trim().length >= 1 && name.trim().length <= 40;
  return (
    <Section title={t("onboarding.nameTitle")}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) onNext(name.trim());
        }}
      >
        <Field
          label={t("onboarding.nameLabel")}
          hint={t("onboarding.nameHint")}
          value={name}
          maxLength={40}
          autoComplete="off"
          onChange={(e) => setName(e.target.value)}
        />
        <Button type="submit" size="full" disabled={!valid}>
          {t("common.continue")}
        </Button>
      </form>
    </Section>
  );
}

function PinStep({ onDone }: { onDone: (pin: string | null) => void }) {
  const t = useTranslations("onboarding");
  const [first, setFirst] = useState<string | null>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Handled in the keypad callback (not an effect) so re-renders can't submit twice.
  const enter = (next: string) => {
    setError(null);
    setValue(next);
    if (next.length !== 4) return;
    if (first === null) {
      setFirst(next);
      setValue("");
    } else if (first === next) {
      onDone(next);
    } else {
      setError(t("pinMismatch"));
      setFirst(null);
      setValue("");
    }
  };

  return (
    <Section title={first === null ? t("pinTitle") : t("pinConfirm")}>
      <p>{t("pinBody")}</p>
      {error ? (
        <p role="alert" className="text-margin font-semibold">
          {error}
        </p>
      ) : null}
      <PinPad
        value={value}
        onChange={enter}
        label={first === null ? t("pinTitle") : t("pinConfirm")}
      />
      <Button variant="quiet" data-testid="pin-skip" onClick={() => onDone(null)}>
        {t("pinSkip")}
      </Button>
    </Section>
  );
}

function ClassStep({
  signedIn,
  onDone,
}: {
  signedIn: boolean;
  onDone: (code: string | null) => void;
}) {
  const t = useTranslations("onboarding");
  const tc = useTranslations("common");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <Section title={t("classTitle")}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const c = normaliseJoinCode(code);
          if (!JOIN_CODE_RE.test(c)) return setError(t("classInvalid"));
          onDone(c);
        }}
        noValidate
      >
        <Field
          label={t("classLabel")}
          hint={signedIn ? t("classHint") : `${t("classHint")} ${t("classSavedForLater")}`}
          value={code}
          maxLength={8}
          autoCapitalize="characters"
          autoComplete="off"
          onChange={(e) => {
            setError(null);
            setCode(e.target.value.toUpperCase());
          }}
          error={error}
          className="tracking-[0.3em] uppercase"
        />
        <Button type="submit" size="full" disabled={code.trim().length === 0}>
          {tc("continue")}
        </Button>
        <Button variant="quiet" data-testid="class-skip" onClick={() => onDone(null)}>
          {t("classSkip")}
        </Button>
      </form>
    </Section>
  );
}

function ConsentStep({ profile, onDone }: { profile: LocalProfile; onDone: () => void }) {
  const t = useTranslations("onboarding");
  const session = useApp((s) => s.session);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const agree = async () => {
    const supabase = getSupabase();
    if (!supabase || !session) return;
    setBusy(true);
    const res = await saveProfileWithConsent(supabase, profile.id, session.user.id);
    setBusy(false);
    if (res.ok) {
      setMessage({ ok: true, text: t("consentSaved") });
      setTimeout(onDone, 600);
    } else {
      setMessage({ ok: false, text: t("consentFailed") });
    }
  };

  return (
    <Section title={t("consentTitle")}>
      <NameSlip profile={profile} compact />
      <p>{t("consentBody", { name: profile.nickname })}</p>
      <label className="border-rule-strong bg-page has-[:focus-visible]:outline-focus flex cursor-pointer items-start gap-3 rounded-lg border-2 p-4 has-[:focus-visible]:outline-3">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => setChecked(e.target.checked)}
          className="accent-ink mt-1 size-6 shrink-0"
        />
        <span>
          {t("consentCheck", { name: profile.nickname })}{" "}
          <Link href="/privacy" className="text-ink font-semibold underline" target="_blank">
            Privacy Policy
          </Link>
        </span>
      </label>
      {message ? (
        <p
          role={message.ok ? "status" : "alert"}
          className={cn("font-semibold", message.ok ? "text-ink" : "text-margin")}
        >
          {message.text}
        </p>
      ) : null}
      <Button size="full" onClick={agree} disabled={!checked || busy}>
        {t("consentAgree")}
      </Button>
      <Button variant="quiet" onClick={onDone}>
        {t("consentLater")}
      </Button>
    </Section>
  );
}
