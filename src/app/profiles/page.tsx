"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useLiveQuery } from "dexie-react-hooks";
import { CloudCheck, Lock, LogIn, Smartphone, UserRoundPlus } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Wordmark } from "@/components/ui/logo";
import { PinPad } from "@/components/ui/pin-pad";
import { db, type LocalProfile } from "@/lib/db";
import { checkPin, setPin } from "@/lib/profiles/service";
import { markUnlocked } from "@/lib/profiles/unlock";
import { useApp } from "@/stores/app";

/** "Who is learning?" picker for siblings sharing one phone. */
export default function ProfilesPage() {
  const t = useTranslations("profiles");
  const router = useRouter();
  const profiles = useLiveQuery(() => db().profiles.orderBy("createdAt").toArray(), []);
  const session = useApp((s) => s.session);
  const setActiveProfile = useApp((s) => s.setActiveProfile);
  const [selected, setSelected] = useState<LocalProfile | null>(null);

  useEffect(() => {
    if (profiles && profiles.length === 0) router.replace("/login");
  }, [profiles, router]);

  const open = (p: LocalProfile) => {
    setActiveProfile(p.id);
    markUnlocked(p.id);
    router.replace("/home");
  };

  return (
    <main className="bg-bg flex flex-1 flex-col">
      <div className="mx-auto flex w-full max-w-lg flex-col gap-6 px-4 py-6">
        <Wordmark compact className="self-center" />
        {selected ? (
          <PinGate
            profile={selected}
            onCancel={() => setSelected(null)}
            onUnlock={() => open(selected)}
          />
        ) : (
          <>
            <h1 className="font-display text-center text-3xl font-bold">{t("title")}</h1>
            <ul className="grid grid-cols-2 gap-3">
              {profiles?.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => (p.pin ? setSelected(p) : open(p))}
                    className="border-line bg-card hover:border-primary flex w-full flex-col items-center gap-2.5 rounded-3xl border-[1.5px] px-3 py-5 text-center"
                  >
                    <Avatar avatar={p.avatar} size="lg" />
                    <span className="flex items-center gap-1.5 text-lg font-bold">
                      {p.nickname}
                      {p.pin ? <Lock aria-label="PIN" className="text-muted size-4" /> : null}
                    </span>
                    <span className="text-muted flex items-center gap-1 text-xs">
                      {p.consent === "granted" ? (
                        <>
                          <CloudCheck aria-hidden className="text-success size-4" />
                          {t("saved")}
                        </>
                      ) : (
                        <>
                          <Smartphone aria-hidden className="size-4" />
                          {t("guest")}
                        </>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <Link href="/onboarding" className={buttonVariants({ variant: "soft", size: "lg" })}>
              <UserRoundPlus aria-hidden />
              {t("add")}
            </Link>
            {!session ? (
              <Link href="/login" className={buttonVariants({ variant: "ghost" })}>
                <LogIn aria-hidden />
                {t("signIn")}
              </Link>
            ) : null}
          </>
        )}
      </div>
    </main>
  );
}

function PinGate({
  profile,
  onCancel,
  onUnlock,
}: {
  profile: LocalProfile;
  onCancel: () => void;
  onUnlock: () => void;
}) {
  const t = useTranslations("profiles");
  const tc = useTranslations("common");
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [lockedUntil, setLockedUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [forgot, setForgot] = useState(false);

  useEffect(() => {
    if (lockedUntil <= Date.now()) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [lockedUntil]);

  // Checked from the keypad handler (not an effect) so each entry is verified exactly once.
  const enter = async (next: string) => {
    setValue(next);
    if (next.length !== 4) return;
    const res = await checkPin(profile.id, next);
    if (res.ok) return onUnlock();
    setValue("");
    if (res.lockedMs > 0) {
      setLockedUntil(Date.now() + res.lockedMs);
      setNow(Date.now());
      setError(null);
    } else {
      setError(t("wrongPin", { count: res.triesLeft }));
    }
  };

  const lockedSeconds = Math.ceil(Math.max(0, lockedUntil - now) / 1000);

  if (forgot) {
    return <GrownUpCheck profile={profile} onCancel={() => setForgot(false)} onPassed={onUnlock} />;
  }

  return (
    <section className="flex flex-col items-center gap-4">
      <Avatar avatar={profile.avatar} size="lg" />
      <h1 className="font-display text-center text-2xl font-bold">
        {t("enterPin", { name: profile.nickname })}
      </h1>
      <p role="alert" className="text-danger min-h-6 font-semibold">
        {lockedSeconds > 0 ? t("locked", { seconds: lockedSeconds }) : error}
      </p>
      <PinPad
        value={value}
        onChange={(v) => void enter(v)}
        disabled={lockedSeconds > 0}
        label={t("enterPin", { name: profile.nickname })}
      />
      <div className="flex gap-3">
        <Button variant="ghost" onClick={onCancel}>
          {tc("cancel")}
        </Button>
        <Button variant="ghost" onClick={() => setForgot(true)}>
          {t("forgotPin")}
        </Button>
      </div>
    </section>
  );
}

/**
 * "Forgot PIN" grown-up gate: a multiplication a young child is unlikely to answer. The PIN
 * only separates siblings, so this is proportionate; it is not account security (ADR-0014).
 */
function GrownUpCheck({
  profile,
  onCancel,
  onPassed,
}: {
  profile: LocalProfile;
  onCancel: () => void;
  onPassed: () => void;
}) {
  const t = useTranslations("profiles");
  const tc = useTranslations("common");
  const [[a, b]] = useState(() => [
    6 + Math.floor(Math.random() * 4),
    7 + Math.floor(Math.random() * 3),
  ]);
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState(false);
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (Number(answer) !== a * b) return setError(true);
        await setPin(profile.id, null);
        onPassed();
      }}
    >
      <h1 className="font-display text-2xl font-bold">{t("forgotPin")}</h1>
      <Field
        label={t("grownUpCheck", { a, b })}
        inputMode="numeric"
        value={answer}
        onChange={(e) => {
          setAnswer(e.target.value.replace(/\D/g, ""));
          setError(false);
        }}
        error={error ? tc("tryAgain") : null}
      />
      <Button type="submit" size="lg" block>
        {t("removePin")}
      </Button>
      <Button variant="ghost" onClick={onCancel}>
        {tc("cancel")}
      </Button>
    </form>
  );
}
