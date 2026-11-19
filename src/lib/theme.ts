/** Colour theme (dark mode). The choice lives in the persisted app store (`edureach-app`). */
export type ThemeChoice = "system" | "light" | "dark";
export type Theme = "light" | "dark";

const DARK_QUERY = "(prefers-color-scheme: dark)";

export function resolveTheme(choice: ThemeChoice, systemDark: boolean): Theme {
  return choice === "system" ? (systemDark ? "dark" : "light") : choice;
}

export function systemPrefersDark(): boolean {
  return typeof matchMedia === "function" && matchMedia(DARK_QUERY).matches;
}

/** Sets `<html data-theme>`, which switches the colour tokens in globals.css. */
export function applyTheme(choice: ThemeChoice) {
  document.documentElement.dataset.theme = resolveTheme(choice, systemPrefersDark());
}

/** Calls `cb` when the phone switches between light and dark. */
export function onSystemThemeChange(cb: () => void): () => void {
  if (typeof matchMedia !== "function") return () => undefined;
  const mq = matchMedia(DARK_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

/**
 * Runs in <head> before the first paint, so a dark-mode user never sees a white flash. Static
 * pages can't know the choice on the server; this reads it from the store's localStorage entry.
 */
export const THEME_SCRIPT = `try{var t=(JSON.parse(localStorage.getItem("edureach-app")||"{}").state||{}).theme;if(t!=="light"&&t!=="dark")t=matchMedia("${DARK_QUERY}").matches?"dark":"light";document.documentElement.dataset.theme=t}catch(e){}`;
