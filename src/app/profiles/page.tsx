"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useLiveQuery } from "dexie-react-hooks";
import { Plus } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { PinPad } from "@/components/ui/pin-pad";
import { NameSlip } from "@/components/name-slip";
import { db, type LocalProfile } from "@/lib/db";
import { checkPin, setPin } from "@/lib/profiles/service";
import { markUnlocked } from "@/lib/profiles/unlock";
import { useApp } from "@/stores/app";

export default function ProfilesPage() {
  const t = useTranslations("profiles");
  const router = useRouter();
  const profiles = useLiveQuery(() => db().profiles.orderBy("createdAt").toArray(), []);
  const setActiveProfile = useApp((s) => s.setActiveProfile);
  const [selected, setSelected] = useState<LocalProfile | null>(null);

  useEffect(() => {
    if (profiles && profiles.length === 0) router.replace("/welcome");
  }, [profiles, router]);

  const open = (p: LocalProfile) => {
    setActiveProfile(p.id);
    markUnlocked(p.id);
    router.replace("/home");
  };

  return (
    <main className="ruled flex flex-1 flex-col">
      <div className="mx-auto flex w-full max-w-md flex-col gap-6 py-8 pr-5 pl-9">
        {selected ? (
          <PinGate
            profile={selected}
            onCancel={() => setSelected(null)}
            onUnlock={() => open(selected)}
          />
        ) : (
          <>
            <h1 className="text-3xl font-bold">{t("title")}</h1>
            <ul className="flex flex-col gap-4">
              {profiles?.map((p) => (
                <li key={p.id}>
                  {/* Notebook cover: brown paper with the name label on it. */}
                  <button
                    type="button"
                    onClick={() => (p.pin ? setSelected(p) : open(p))}
                    className="bg-kraft focus-visible:outline-focus w-full rounded-2xl p-3 text-left focus-visible:outline-3 focus-visible:outline-offset-2"
                  >
                    <NameSlip profile={p} compact />
                    <span className="text-page mt-2 block px-1 text-sm">
                      {p.consent === "granted" ? t("savedOnline") : t("onThisPhone")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <Link
              href="/onboarding"
              className={buttonVariants({ variant: "secondary", size: "full" })}
            >
              <Plus className="size-6" aria-hidden />
              {t("add")}
            </Link>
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
      setError(t("wrongPin", { tries: res.triesLeft }));
    }
  };

  const lockedSeconds = Math.ceil(Math.max(0, lockedUntil - now) / 1000);

  if (forgot) {
    return <GrownUpCheck profile={profile} onCancel={() => setForgot(false)} onPassed={onUnlock} />;
  }

  return (
    <section className="flex flex-col items-center gap-5">
      <NameSlip profile={profile} compact className="w-full" />
      <h1 className="text-2xl font-bold">{t("enterPin", { name: profile.nickname })}</h1>
      <p role="alert" className="text-margin min-h-6 font-semibold">
        {lockedSeconds > 0 ? t("locked", { seconds: lockedSeconds }) : error}
      </p>
      <PinPad
        value={value}
        onChange={(v) => void enter(v)}
        disabled={lockedSeconds > 0}
        label={t("enterPin", { name: profile.nickname })}
      />
      <div className="flex gap-3">
        <Button variant="quiet" onClick={onCancel}>
          {tc("cancel")}
        </Button>
        <Button variant="quiet" onClick={() => setForgot(true)}>
          {t("forgot")}
        </Button>
      </div>
    </section>
  );
}

/**
 * "Forgot PIN" parent gate: a multiplication a young child is unlikely to answer.
 * The PIN only separates siblings, so this is proportionate; it is not account security.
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
  // Lazy state initialiser runs once, so the question stays stable across re-renders.
  const [[a, b]] = useState(() => [
    6 + Math.floor(Math.random() * 4),
    7 + Math.floor(Math.random() * 3),
  ]);
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (Number(answer) !== a * b) return setError(t("grownUpWrong"));
        await setPin(profile.id, null);
        onPassed();
      }}
    >
      <h1 className="text-2xl font-bold">{t("forgot")}</h1>
      <Field
        label={t("grownUpCheck", { a, b })}
        hint={t("pinRemoved")}
        inputMode="numeric"
        value={answer}
        onChange={(e) => setAnswer(e.target.value.replace(/\D/g, ""))}
        error={error}
      />
      <Button type="submit" size="full">
        {tc("continue")}
      </Button>
      <Button variant="quiet" onClick={onCancel}>
        {tc("cancel")}
      </Button>
    </form>
  );
}
