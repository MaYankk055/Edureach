"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { CONTENT_BASE, packUrl } from "@/lib/content/client";
import type { Catalog, CatalogSubject } from "@/lib/content/types";
import { db } from "@/lib/db";
import type { Locale } from "@/lib/i18n/config";
import { CATALOG_CACHE, PACK_CACHE } from "./cache-names";

/**
 * Downloads (FR-OFF-2): a subject's chapter packs in one language, saved into the same cache the
 * service worker serves them from. Each chapter is one file, so an interrupted download resumes
 * where it stopped. A record in IndexedDB remembers what was saved and for which content version.
 */
export interface DownloadRecord {
  subjectKey: string;
  lang: Locale;
  version: string;
  chapters: string[];
  bytes: number;
  at: number;
}

const recordKey = (subjectKey: string, lang: Locale) => `download:${subjectKey}:${lang}`;

export function downloadableChapters(subject: CatalogSubject, lang: Locale) {
  return subject.chapters.filter((c) => (c.packBytes[lang] ?? 0) > 0);
}

export function subjectBytes(subject: CatalogSubject, lang: Locale): number {
  return downloadableChapters(subject, lang).reduce((n, c) => n + (c.packBytes[lang] ?? 0), 0);
}

export function offlineSupported(): boolean {
  return typeof window !== "undefined" && "caches" in window;
}

/** Ask the browser not to clear our storage under pressure (helps on iOS and low-storage phones). */
export async function askPersistentStorage(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

export async function downloadSubject(
  subject: CatalogSubject,
  lang: Locale,
  version: string,
  onProgress?: (done: number, total: number) => void,
): Promise<DownloadRecord> {
  if (!offlineSupported()) throw new Error("offline storage is not available");
  void askPersistentStorage();
  const chapters = downloadableChapters(subject, lang);
  const packs = await caches.open(PACK_CACHE);
  const catalogCache = await caches.open(CATALOG_CACHE);
  const catalogRes = await fetch(`${CONTENT_BASE}/catalog.json`, { cache: "no-store" });
  if (catalogRes.ok) await catalogCache.put(`${CONTENT_BASE}/catalog.json`, catalogRes);

  let done = 0;
  onProgress?.(done, chapters.length);
  for (const c of chapters) {
    const url = packUrl(c.key, lang, version);
    if (!(await packs.match(url))) {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      await packs.put(url, res);
    }
    onProgress?.(++done, chapters.length);
  }
  await pruneOldVersions(
    chapters.map((c) => c.key),
    lang,
    version,
  );
  const record: DownloadRecord = {
    subjectKey: subject.key,
    lang,
    version,
    chapters: chapters.map((c) => c.key),
    bytes: subjectBytes(subject, lang),
    at: Date.now(),
  };
  await db().kv.put({ key: recordKey(subject.key, lang), value: record });
  return record;
}

/** Removes packs of these chapters saved for other content versions. */
async function pruneOldVersions(chapters: string[], lang: Locale, keepVersion: string) {
  const packs = await caches.open(PACK_CACHE);
  const wanted = new Set(chapters.map((c) => `/content/chapters/${c}.${lang}.json`));
  for (const req of await packs.keys()) {
    const url = new URL(req.url);
    if (wanted.has(url.pathname) && url.searchParams.get("v") !== keepVersion)
      await packs.delete(req);
  }
}

export async function removeDownload(subject: CatalogSubject, lang: Locale): Promise<void> {
  if (offlineSupported()) {
    const packs = await caches.open(PACK_CACHE);
    const paths = new Set(subject.chapters.map((c) => `/content/chapters/${c.key}.${lang}.json`));
    for (const req of await packs.keys()) {
      if (paths.has(new URL(req.url).pathname)) await packs.delete(req);
    }
  }
  await db().kv.delete(recordKey(subject.key, lang));
}

/** Every saved subject, keyed `${subjectKey}:${lang}`. */
export function useDownloads(): Map<string, DownloadRecord> | undefined {
  return useLiveQuery(async () => {
    const rows = await db().kv.where("key").startsWith("download:").toArray();
    return new Map(
      rows.map((r) => {
        const rec = r.value as DownloadRecord;
        return [`${rec.subjectKey}:${rec.lang}`, rec] as const;
      }),
    );
  }, []);
}

/**
 * After a content update, refresh saved subjects so they keep working offline. Skipped when the
 * learner turned on data saver; the Downloads screen then offers an Update button instead.
 */
export async function refreshOutdated(catalog: Catalog): Promise<number> {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (conn?.saveData) return 0;
  const rows = await db().kv.where("key").startsWith("download:").toArray();
  let refreshed = 0;
  for (const r of rows) {
    const rec = r.value as DownloadRecord;
    if (rec.version === catalog.version) continue;
    const subject = catalog.subjects.find((s) => s.key === rec.subjectKey);
    if (!subject) continue;
    await downloadSubject(subject, rec.lang, catalog.version);
    refreshed++;
  }
  return refreshed;
}

export async function storageUse(): Promise<{ usage: number; quota: number } | null> {
  try {
    const e = await navigator.storage?.estimate?.();
    return e?.usage != null && e.quota != null ? { usage: e.usage, quota: e.quota } : null;
  } catch {
    return null;
  }
}

export function formatBytes(n: number, lang: Locale): string {
  const fmt = new Intl.NumberFormat(lang === "en" ? "en-IN" : `${lang}-IN`, {
    maximumFractionDigits: 1,
  });
  if (n < 1024) return `${fmt.format(n)} B`;
  if (n < 1024 * 1024) return `${fmt.format(n / 1024)} KB`;
  return `${fmt.format(n / 1024 / 1024)} MB`;
}
