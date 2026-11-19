"use client";

import { useEffect, useState } from "react";
import type { Locale } from "@/lib/i18n/config";
import { useApp } from "@/stores/app";
import type { Catalog, ChapterPack } from "./types";

/**
 * Content is served as static JSON from the app's own origin (`public/content/`, built by
 * `pnpm content build`) and cached by the service worker, so it works for guests, without
 * Supabase, and offline once opened. Phase 5 adds explicit downloads of whole packs.
 */
export const CONTENT_BASE = "/content";
/** Unreviewed preview packs. Only exist locally after `pnpm content build --preview`. */
export const PREVIEW_BASE = "/content-preview";
/** Everything including AI drafts (each marked), for learners who turn on Beta in Settings. */
export const BETA_BASE = "/content-beta";

/** The content folder this device reads: approved packs, or Beta packs when the toggle is on. */
export function useContentBase(): string {
  return useApp((s) => (s.betaContent ? BETA_BASE : CONTENT_BASE));
}

export type Load<T> =
  | { status: "loading" }
  | { status: "ready"; data: T }
  | { status: "missing" }
  | { status: "error" };

async function getJson<T>(url: string): Promise<T | null> {
  const res = await fetch(url);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return (await res.json()) as T;
}

const catalogRequests = new Map<string, Promise<Catalog | null>>();

/** The catalog, fetched once per page load and shared by every component that needs it. */
export function fetchCatalog(base = CONTENT_BASE): Promise<Catalog | null> {
  let request = catalogRequests.get(base);
  if (!request) {
    request = getJson<Catalog>(`${base}/catalog.json`).then((catalog) => {
      if (catalog && !Array.isArray(catalog.subjects)) throw new Error("catalog has no subjects");
      return catalog;
    });
    request.catch(() => catalogRequests.delete(base)); // let a later render retry
    catalogRequests.set(base, request);
  }
  return request;
}

/**
 * A chapter pack's URL. The catalog version in the query string makes each build's packs new
 * URLs, so the service worker can cache them forever (and Downloads saves exactly these URLs).
 */
export function packUrl(
  chapter: string,
  lang: Locale,
  version: string,
  base = CONTENT_BASE,
): string {
  return `${base}/chapters/${chapter}.${lang}.json?v=${version}`;
}

export async function fetchChapterPack(
  chapter: string,
  lang: Locale,
  version: string,
  base = CONTENT_BASE,
): Promise<ChapterPack | null> {
  return getJson<ChapterPack>(packUrl(chapter, lang, version, base));
}

/**
 * Loads something once per key. The result is stored with its key, so a new key reads as
 * "loading" straight away without setting state inside the effect.
 */
function useLoad<T>(key: string | null, load: () => Promise<T | null>): Load<T> {
  const [result, setResult] = useState<{ key: string; state: Load<T> } | null>(null);
  useEffect(() => {
    if (!key) return;
    let alive = true;
    load().then(
      (data) =>
        alive &&
        setResult({ key, state: data ? { status: "ready", data } : { status: "missing" } }),
      () => alive && setResult({ key, state: { status: "error" } }),
    );
    return () => {
      alive = false;
    };
    // `load` is rebuilt every render; `key` captures everything it depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return result && result.key === key ? result.state : { status: "loading" };
}

export function useCatalog(explicitBase?: string): Load<Catalog> {
  const deviceBase = useContentBase();
  const base = explicitBase ?? deviceBase;
  return useLoad(base, () => fetchCatalog(base));
}

export function useChapterPack(
  chapter: string | null,
  lang: Locale | null,
  version: string | null,
  explicitBase?: string,
): Load<ChapterPack> {
  const deviceBase = useContentBase();
  const base = explicitBase ?? deviceBase;
  const key = chapter && lang && version ? `${base}|${chapter}|${lang}|${version}` : null;
  return useLoad(key, () => fetchChapterPack(chapter!, lang!, version!, base));
}

/** Several chapter packs in one language (missing packs are skipped). */
export function useChapterPacks(
  chapters: string[],
  lang: Locale | null,
  version: string | null,
  explicitBase?: string,
): Load<ChapterPack[]> {
  const deviceBase = useContentBase();
  const base = explicitBase ?? deviceBase;
  const unique = [...new Set(chapters)].sort();
  const key = lang && version ? `${base}|${lang}|${version}|${unique.join(",")}` : null;
  return useLoad(key, async () => {
    const packs = await Promise.all(unique.map((c) => fetchChapterPack(c, lang!, version!, base)));
    return packs.filter((p): p is ChapterPack => !!p);
  });
}
