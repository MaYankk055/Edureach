/**
 * Structured JSON logs for the server (Phase 8, NFR-5). One line per event, readable in Vercel's
 * log viewer and by any log drain. Never pass message text, names, e-mails or tokens: log ids,
 * counts, statuses and timings only.
 */
type Level = "info" | "warn" | "error";
type Field = string | number | boolean | null | undefined;

export function log(level: Level, event: string, fields: Record<string, Field> = {}) {
  const line = JSON.stringify({
    level,
    event,
    at: new Date().toISOString(),
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7),
    ...fields,
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

/** Error to a loggable string without stack traces of user input. */
export function errorName(e: unknown): string {
  return e instanceof Error ? `${e.name}: ${e.message}`.slice(0, 200) : String(e).slice(0, 200);
}
