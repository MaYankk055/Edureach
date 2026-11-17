"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronLeft, Mail, Phone } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { getSupabase } from "@/lib/supabase/client";
import { useOnline } from "@/lib/use-online";
import { cn } from "@/lib/utils";

type Tab = "google" | "email" | "phone";
const emailSchema = z.email();
const codeSchema = z.string().regex(/^\d{6}$/);

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
      <path
        fill="#4285F4"
        d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.7z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1 .7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9h-4v3.1A12 12 0 0 0 12 24z"
      />
      <path fill="#FBBC05" d="M5.4 14.4a7.2 7.2 0 0 1 0-4.7V6.6h-4a12 12 0 0 0 0 10.9l4-3.1z" />
      <path
        fill="#EA4335"
        d="M12 4.8c1.7 0 3.3.6 4.5 1.8l3.4-3.4A12 12 0 0 0 1.4 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8z"
      />
    </svg>
  );
}

export default function LoginPage() {
  const t = useTranslations("login");
  const tc = useTranslations("common");
  const router = useRouter();
  const online = useOnline();
  const supabase = getSupabase();
  const [tab, setTab] = useState<Tab>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const guard = () => {
    if (!online) {
      setError(t("errorOffline"));
      return false;
    }
    return true;
  };

  const google = async () => {
    if (!supabase || !guard()) return;
    setBusy(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      setError(t("errorGeneric"));
      setBusy(false);
    }
  };

  const sendCode = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!emailSchema.safeParse(email.trim()).success) return setError(t("errorInvalidEmail"));
    if (!supabase || !guard()) return;
    setBusy(true);
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: true },
    });
    setBusy(false);
    if (error) return setError(t("errorGeneric"));
    setSentTo(email.trim());
  };

  const verify = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!codeSchema.safeParse(code).success) return setError(t("errorInvalidCode"));
    if (!supabase || !sentTo || !guard()) return;
    setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ email: sentTo, token: code, type: "email" });
    setBusy(false);
    if (error) return setError(t("errorInvalidCode"));
    router.replace("/auth/callback");
  };

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: "email", label: t("email"), icon: <Mail className="size-5" aria-hidden /> },
    { id: "google", label: t("google"), icon: <GoogleMark /> },
    { id: "phone", label: t("phone"), icon: <Phone className="size-5" aria-hidden /> },
  ];

  return (
    <main className="ruled flex flex-1 flex-col">
      <div className="mx-auto flex w-full max-w-md flex-col gap-6 py-6 pr-5 pl-9">
        <Link
          href="/welcome"
          className="text-ink focus-visible:outline-focus flex min-h-12 w-fit items-center gap-1 font-semibold focus-visible:outline-3"
        >
          <ChevronLeft className="size-5" aria-hidden />
          {tc("back")}
        </Link>
        <h1 className="text-3xl font-bold">{t("title")}</h1>

        {!supabase ? (
          <p role="status" className="border-kraft bg-kraft-soft rounded-lg border-2 p-4">
            {t("notConfigured")}
          </p>
        ) : (
          <>
            <div role="tablist" aria-label={t("title")} className="grid grid-cols-3 gap-2">
              {tabs.map((x) => (
                <button
                  key={x.id}
                  role="tab"
                  id={`tab-${x.id}`}
                  aria-selected={tab === x.id}
                  aria-controls={`panel-${x.id}`}
                  onClick={() => {
                    setTab(x.id);
                    setError(null);
                  }}
                  className={cn(
                    "focus-visible:outline-focus flex min-h-12 items-center justify-center gap-2 rounded-lg border-2 font-semibold focus-visible:outline-3 focus-visible:outline-offset-2",
                    tab === x.id
                      ? "border-ink bg-ink text-page"
                      : "border-rule-strong bg-page text-ink",
                  )}
                >
                  {x.icon}
                  {x.label}
                </button>
              ))}
            </div>

            <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
              {tab === "google" ? (
                <Button size="full" variant="secondary" onClick={google} disabled={busy}>
                  <GoogleMark />
                  {t("continueGoogle")}
                </Button>
              ) : null}

              {tab === "phone" ? (
                <p className="bg-rule-soft rounded-lg p-4">{t("phoneSoon")}</p>
              ) : null}

              {tab === "email" && !sentTo ? (
                <form onSubmit={sendCode} className="flex flex-col gap-4" noValidate>
                  <Field
                    label={t("emailLabel")}
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    error={error}
                  />
                  <Button type="submit" size="full" disabled={busy}>
                    {t("sendCode")}
                  </Button>
                </form>
              ) : null}

              {tab === "email" && sentTo ? (
                <form onSubmit={verify} className="flex flex-col gap-4" noValidate>
                  <p role="status">{t("codeSent", { email: sentTo })}</p>
                  <Field
                    label={t("codeLabel")}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                    error={error}
                    className="text-center text-2xl tracking-[0.4em]"
                  />
                  <Button type="submit" size="full" disabled={busy}>
                    {t("verify")}
                  </Button>
                  <Button
                    variant="quiet"
                    onClick={() => {
                      setSentTo(null);
                      setCode("");
                      setError(null);
                    }}
                  >
                    {t("useAnotherEmail")}
                  </Button>
                </form>
              ) : null}

              {tab === "google" && error ? (
                <p role="alert" className="text-margin mt-3 font-semibold">
                  {error}
                </p>
              ) : null}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
