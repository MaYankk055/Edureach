"use client";

import { Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";
import { onSystemThemeChange, resolveTheme, systemPrefersDark } from "@/lib/theme";
import { useApp } from "@/stores/app";

/** The theme actually showing (follows the phone while the choice is "system"). */
export function useShownTheme() {
  const choice = useApp((s) => s.theme);
  const systemDark = useSyncExternalStore(onSystemThemeChange, systemPrefersDark, () => false);
  return resolveTheme(choice, systemDark);
}

/** One-tap switch between light and dark. Settings → Theme also offers "same as phone". */
export function ThemeToggle({ className }: { className?: string }) {
  const t = useTranslations("settings");
  const setTheme = useApp((s) => s.setTheme);
  const shown = useShownTheme();
  const dark = shown === "dark";
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label={dark ? t("switchToLight") : t("switchToDark")}
      title={dark ? t("switchToLight") : t("switchToDark")}
      className={cn(
        "bg-primary-soft text-primary-strong grid size-11 shrink-0 place-items-center rounded-xl",
        className,
      )}
    >
      {dark ? <Sun aria-hidden className="size-5" /> : <Moon aria-hidden className="size-5" />}
    </button>
  );
}
