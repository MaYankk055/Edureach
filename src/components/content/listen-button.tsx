"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Square, Volume2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { SPEECH_LANG, type Locale } from "@/lib/i18n/config";
import { cn } from "@/lib/utils";

const noopSubscribe = () => () => {};

/**
 * Reads text aloud with the browser's speech engine (works offline on most Android phones
 * when the language voice is installed). Hidden when the browser has no speech support.
 */
export function ListenButton({
  text,
  lang,
  className,
  label,
}: {
  text: string;
  lang: Locale;
  className?: string;
  label?: string;
}) {
  const t = useTranslations("lesson");
  const supported = useSyncExternalStore(
    noopSubscribe,
    () => "speechSynthesis" in window,
    () => false,
  );
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    return () => {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  if (!supported) return null;

  const toggle = () => {
    const synth = window.speechSynthesis;
    if (speaking) {
      synth.cancel();
      setSpeaking(false);
      return;
    }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = SPEECH_LANG[lang];
    u.rate = 0.9;
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    synth.cancel();
    synth.speak(u);
    setSpeaking(true);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={speaking}
      className={cn(
        "text-primary-strong hover:bg-primary-soft inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold",
        className,
      )}
    >
      {speaking ? (
        <Square aria-hidden className="size-4" />
      ) : (
        <Volume2 aria-hidden className="size-5" />
      )}
      {speaking ? t("stop") : (label ?? t("listen"))}
    </button>
  );
}
