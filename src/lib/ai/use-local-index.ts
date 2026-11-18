"use client";

import { useMemo } from "react";
import { tr } from "@/lib/content/catalog";
import { useCatalog, useChapterPacks } from "@/lib/content/client";
import type { Catalog } from "@/lib/content/types";
import type { LocalProfile } from "@/lib/db";
import { lessonGrade, pathForGrade, sessionLang } from "@/lib/learning/path";
import { buildIndex, passagesFrom } from "./retrieve";

/**
 * Search index over the learner's published lessons, built on the device (the offline tutor,
 * FR-AI-1). Same code as the server's retrieval, so offline answers cite the same passages.
 */
export function useLocalIndex(profile: LocalProfile) {
  const catalog = useCatalog();
  const cat: Catalog | null = catalog.status === "ready" ? catalog.data : null;
  const path = cat
    ? pathForGrade(cat, lessonGrade(profile.gradeLevel), profile.lang).filter((e) => e.available)
    : [];
  const lang = sessionLang(
    path.map((e) => e.concept),
    profile.lang,
  );
  const usable = path.filter((e) => lang && e.concept.published.includes(lang));
  const packs = useChapterPacks(
    usable.map((e) => e.chapterKey),
    lang,
    cat?.version ?? null,
  );
  const ready = packs.status === "ready" ? packs.data : null;
  const index = useMemo(() => {
    if (!ready || !cat || !lang) return null;
    const titles = new Map(usable.map((e) => [e.slug, tr(e.concept.title, lang)]));
    return buildIndex(passagesFrom(ready, (slug) => titles.get(slug) ?? slug));
    // usable is derived from cat and lang
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, cat, lang]);
  return {
    index,
    lang,
    catalog: cat,
    path: usable,
    packs: ready,
    // With nothing published for this class there are no packs to wait for.
    loading: catalog.status === "loading" || (usable.length > 0 && packs.status === "loading"),
  };
}
