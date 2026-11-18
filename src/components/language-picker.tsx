"use client";

import { Volume2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { LOCALES, LOCALE_NAMES, SPEECH_LANG, type Locale } from "@/lib/i18n/config";
import { cn, speak } from "@/lib/utils";

/**
 * Language chips, each written in its own script. Choosing one also reads the name aloud,
 * so a child who can't read yet hears which language they picked.
 */
export function LanguagePicker({
  value,
  onChange,
  size = "md",
  className,
}: {
  value: Locale;
  onChange: (l: Locale) => void;
  size?: "md" | "lg";
  className?: string;
}) {
  const t = useTranslations("a11y");
  const locale = useLocale() as Locale;
  return (
    <div
      role="radiogroup"
      aria-label={t("chooseLanguage")}
      className={cn("flex flex-wrap gap-2", size === "lg" && "flex-col", className)}
    >
      {LOCALES.map((l) => {
        const on = l === value;
        return (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={on}
            lang={l}
            onClick={() => {
              onChange(l);
              speak(LOCALE_NAMES[l], SPEECH_LANG[l]);
            }}
            className={cn(
              "inline-flex items-center gap-2 rounded-full border-[1.5px] font-semibold transition-colors",
              size === "lg"
                ? "min-h-16 justify-between rounded-2xl px-5 text-xl"
                : "min-h-11 px-4 text-[15px]",
              on
                ? "border-primary bg-primary-soft text-primary-strong"
                : "border-line bg-card text-ink hover:border-primary/50",
            )}
          >
            {on || size === "lg" ? <Volume2 aria-hidden className="size-4.5" /> : null}
            {/* Names in a script the page isn't using are drawn with the phone's own font, so an
                English page doesn't download ~250 KB of Hindi and Gujarati fonts for two words. */}
            <span className={cn(l !== locale && "font-[system-ui,sans-serif]")}>
              {LOCALE_NAMES[l]}
            </span>
          </button>
        );
      })}
    </div>
  );
}
