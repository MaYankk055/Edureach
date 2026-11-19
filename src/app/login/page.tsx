"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  KeyRound,
  Mail,
  School,
  ShieldCheck,
  Smartphone,
  UserRound,
  Users,
  WifiOff,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { LanguagePicker } from "@/components/language-picker";
import { useActiveProfile } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Wordmark } from "@/components/ui/logo";
import { updateProfile, JOIN_CODE_RE, normaliseJoinCode } from "@/lib/profiles/service";
import { getSupabase } from "@/lib/supabase/client";
import { useOnline } from "@/lib/use-online";
import { cn } from "@/lib/utils";
import { useApp } from "@/stores/app";

type Tab = "google" | "email" | "phone";
// Plain checks instead of Zod: this is the first screen, and Zod would add ~30 KB to it.
// Supabase validates the address again before sending the code.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CODE_RE = /^\d{6}$/;

/** Google's "G" mark, used as Google's sign-in branding guidelines require. */
function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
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
  const router = useRouter();
  const online = useOnline();
  const supabase = getSupabase();
  const profile = useActiveProfile();
  const deviceLocale = useApp((s) => s.deviceLocale);
  const setDeviceLocale = useApp((s) => s.setDeviceLocale);
  const pendingClassCode = useApp((s) => s.pendingClassCode);
  const setPendingClassCode = useApp((s) => s.setPendingClassCode);

  const [tab, setTab] = useState<Tab>("google");
  const [classCode, setClassCode] = useState(pendingClassCode ?? "");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const locale = profile?.lang ?? deviceLocale;

  /** Validate and remember the optional class code. Returns false if it is malformed. */
  const keepClassCode = () => {
    const c = normaliseJoinCode(classCode);
    if (c && !JOIN_CODE_RE.test(c)) {
      setCodeError(t("classCodeInvalid"));
      return false;
    }
    setCodeError(null);
    setPendingClassCode(c || null);
    return true;
  };

  const ready = () => {
    setError(null);
    if (!keepClassCode()) return false;
    if (!online) {
      setError(t("offline"));
      return false;
    }
    return !!supabase;
  };

  const google = async () => {
    if (!ready() || !supabase) return;
    setBusy(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      setError(t("error"));
      setBusy(false);
    }
  };

  const sendCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready() || !supabase) return;
    const value = email.trim();
    if (!EMAIL_RE.test(value)) return setError(t("error"));
    setBusy(true);
    const { error } = await supabase.auth.signInWithOtp({
      email: value,
      options: { shouldCreateUser: true },
    });
    setBusy(false);
    if (error) return setError(t("error"));
    setSentTo(value);
  };

  const verify = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!CODE_RE.test(code)) return setError(t("badCode"));
    if (!supabase || !sentTo) return;
    setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ email: sentTo, token: code, type: "email" });
    setBusy(false);
    if (error) return setError(t("badCode"));
    router.replace("/auth/callback");
  };

  const guest = () => {
    if (!keepClassCode()) return;
    router.push("/onboarding");
  };

  const changeLocale = (l: typeof deviceLocale) => {
    setDeviceLocale(l);
    if (profile) void updateProfile(profile.id, { lang: l });
  };

  const classCodeField = (
    <Field
      label={t("classCode")}
      hint={t("classCodeHint")}
      icon={<School />}
      placeholder="EDU123"
      autoCapitalize="characters"
      autoComplete="off"
      maxLength={8}
      value={classCode}
      onChange={(e) => setClassCode(e.target.value.toUpperCase())}
      error={codeError}
      className="[&_input]:tracking-[0.12em]"
    />
  );

  const tabs: { id: Tab; label: string; icon: ReactNode; soon?: boolean }[] = [
    { id: "google", label: t("tabGoogle"), icon: <UserRound aria-hidden /> },
    { id: "email", label: t("tabEmail"), icon: <Mail aria-hidden /> },
    { id: "phone", label: t("tabPhone"), icon: <Smartphone aria-hidden />, soon: true },
  ];

  return (
    <main className="bg-bg relative flex flex-1 flex-col items-center overflow-hidden px-4 pt-5 pb-10">
      {/* Soft background shapes (decorative). */}
      <div
        aria-hidden
        className="bg-accent-soft pointer-events-none absolute -top-16 -left-20 size-72 rounded-full"
      />
      <div
        aria-hidden
        className="bg-primary-soft pointer-events-none absolute -right-24 -bottom-24 size-96 rounded-full"
      />

      <div className="relative flex w-full max-w-[460px] items-center justify-end gap-2 sm:absolute sm:top-6 sm:right-7 sm:w-auto sm:max-w-none">
        <ThemeToggle />
        <LanguagePicker value={locale} onChange={changeLocale} />
      </div>

      <div className="relative mt-6 flex w-full max-w-[460px] flex-col items-center gap-3.5 sm:mt-14">
        <Wordmark />
        <Facts />

        <section className="border-line bg-card w-full overflow-hidden rounded-3xl border-[1.5px] shadow-[0_2px_0_var(--line),0_24px_48px_-24px_rgba(34,81,204,0.3)]">
          <div className="bg-primary text-on-solid relative overflow-hidden px-7 pt-6 pb-5">
            <span
              aria-hidden
              className="bg-accent absolute -top-14 -right-11 size-32 rounded-full opacity-90"
            />
            <span
              aria-hidden
              className="border-on-solid/45 absolute top-[62px] right-11 size-11 rounded-full border-[3px] border-dashed"
            />
            <h1 className="font-display relative pr-20 text-[28px] leading-[1.1] font-bold">
              {t("title")}
            </h1>
            <p className="relative mt-1.5 opacity-90">{t("subtitle")}</p>
          </div>

          {!supabase ? (
            <div className="flex flex-col gap-3.5 px-5 pt-5">
              <p role="status" className="bg-accent-soft text-accent-ink rounded-xl p-4">
                {t("notConfigured")}
              </p>
              {classCodeField}
            </div>
          ) : (
            <>
              <div
                role="tablist"
                aria-label={t("title")}
                className="bg-wash mx-5 mt-4.5 flex gap-1.5 rounded-2xl p-1.5"
              >
                {tabs.map((x) => (
                  <button
                    key={x.id}
                    role="tab"
                    type="button"
                    id={`tab-${x.id}`}
                    aria-selected={tab === x.id}
                    aria-controls={`panel-${x.id}`}
                    onClick={() => {
                      setTab(x.id);
                      setError(null);
                    }}
                    className={cn(
                      "flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-1 text-sm font-semibold whitespace-nowrap sm:text-[15px] [&_svg]:hidden [&_svg]:size-4.5 sm:[&_svg]:block",
                      tab === x.id ? "bg-card text-primary-strong shadow-sm" : "text-muted",
                    )}
                  >
                    {x.icon}
                    {x.label}
                    {x.soon ? (
                      <span className="bg-line rounded-md px-1.5 text-[11px]">{t("soon")}</span>
                    ) : null}
                  </button>
                ))}
              </div>

              <div
                role="tabpanel"
                id={`panel-${tab}`}
                aria-labelledby={`tab-${tab}`}
                className="flex flex-col gap-3.5 px-5 pt-5"
              >
                {tab !== "phone" && !sentTo ? classCodeField : null}

                {tab === "google" ? (
                  <Button variant="outline" size="lg" block onClick={google} disabled={busy}>
                    <GoogleMark />
                    {t("continueGoogle")}
                  </Button>
                ) : null}

                {tab === "email" && !sentTo ? (
                  <form onSubmit={sendCode} className="flex flex-col gap-3.5" noValidate>
                    <Field
                      label={t("email")}
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      placeholder={t("emailPlaceholder")}
                      icon={<Mail />}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                    <Button type="submit" size="lg" block disabled={busy}>
                      <Mail aria-hidden />
                      {t("sendCode")}
                    </Button>
                  </form>
                ) : null}

                {tab === "email" && sentTo ? (
                  <form onSubmit={verify} className="flex flex-col gap-3.5" noValidate>
                    <p role="status">{t("codeSent", { email: sentTo })}</p>
                    <Field
                      label={t("code")}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      icon={<KeyRound />}
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                      className="[&_input]:text-xl [&_input]:tracking-[0.4em]"
                    />
                    <Button type="submit" size="lg" block disabled={busy}>
                      {t("verify")}
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setSentTo(null);
                        setCode("");
                        setError(null);
                      }}
                    >
                      {t("changeEmail")}
                    </Button>
                  </form>
                ) : null}

                {tab === "phone" ? (
                  <p className="bg-wash text-muted rounded-xl p-4">{t("phoneSoon")}</p>
                ) : null}

                {error ? (
                  <p
                    role="alert"
                    className="bg-danger-soft text-danger flex items-center gap-2 rounded-xl p-3 text-sm font-semibold"
                  >
                    {!online ? <WifiOff aria-hidden className="size-4.5 shrink-0" /> : null}
                    {error}
                  </p>
                ) : null}
              </div>
            </>
          )}

          <div className="flex flex-col gap-3.5 px-5 pt-4 pb-6">
            <div className="text-muted before:bg-line after:bg-line flex items-center gap-2.5 text-[13px] before:h-px before:flex-1 after:h-px after:flex-1">
              {t("or")}
            </div>
            <Button variant="soft" size="lg" block onClick={guest}>
              <UserRound aria-hidden />
              {t("guest")}
            </Button>
            <p className="text-muted text-center text-[13px] leading-normal">
              {t("guestNote")}
              <br />
              {t("guardianNote")}
            </p>
          </div>
        </section>

        <ul className="text-muted [&_svg]:text-success flex flex-wrap justify-center gap-x-4.5 gap-y-1 text-sm [&_svg]:size-4.5">
          <li className="flex items-center gap-1.5">
            <WifiOff aria-hidden />
            {t("featureOffline")}
          </li>
          <li className="flex items-center gap-1.5">
            <Users aria-hidden />
            {t("featureShared")}
          </li>
          <li className="flex items-center gap-1.5">
            <ShieldCheck aria-hidden />
            {t("featureNoAds")}
          </li>
        </ul>
      </div>
    </main>
  );
}

function Facts() {
  const t = useTranslations("meta");
  return <p className="text-muted -mt-1.5 text-center text-[15px]">{t("facts")}</p>;
}
