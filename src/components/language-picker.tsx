"use client";

import { Check, Volume2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { LOCALES, LOCALE_NAMES, SPEECH_LANG, type Locale } from "@/lib/i18n/config";
import { cn, speak } from "@/lib/utils";

/**
 * Language choice that works before the child can read the UI: each option shows the
 * language in its own script and has a speaker button that says the name aloud.
 */
export function LanguagePicker({
  value,
  onChange,
}: {
  value: Locale;
  onChange: (l: Locale) => void;
}) {
  const t = useTranslations("a11y");
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="sr-only">Language / भाषा / ભાષા</legend>
      {LOCALES.map((l) => {
        const selected = l === value;
        return (
          <div key={l} className="flex items-stretch gap-2">
            <label
              className={cn(
                "has-[:focus-visible]:outline-focus flex min-h-16 flex-1 cursor-pointer items-center gap-3 rounded-xl border-2 px-4 text-2xl font-bold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2",
                selected ? "border-ink bg-ink text-page" : "border-rule-strong bg-page text-ink",
              )}
            >
              <input
                type="radio"
                name="language"
                value={l}
                checked={selected}
                onChange={() => onChange(l)}
                className="sr-only"
                lang={l}
              />
              <span lang={l}>{LOCALE_NAMES[l]}</span>
              {selected ? <Check className="ml-auto size-7" aria-hidden /> : null}
            </label>
            <button
              type="button"
              onClick={() => speak(LOCALE_NAMES[l], SPEECH_LANG[l])}
              aria-label={t("playName", { name: LOCALE_NAMES[l] })}
              className="border-rule-strong bg-page text-ink focus-visible:outline-focus flex w-16 items-center justify-center rounded-xl border-2 focus-visible:outline-3 focus-visible:outline-offset-2"
            >
              <Volume2 className="size-7" aria-hidden />
            </button>
          </div>
        );
      })}
    </fieldset>
  );
}
