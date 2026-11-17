export const LOCALES = ["en", "hi", "gu"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

/** BCP-47 tags for Web Speech (TTS/STT) and Intl formatting. */
export const SPEECH_LANG: Record<Locale, string> = { en: "en-IN", hi: "hi-IN", gu: "gu-IN" };

/** Each language's name in its own script, shown on the language picker. */
export const LOCALE_NAMES: Record<Locale, string> = {
  en: "English",
  hi: "हिन्दी",
  gu: "ગુજરાતી",
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}
