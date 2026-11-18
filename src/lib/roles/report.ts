import type { Catalog, I18nText } from "@/lib/content/types";
import { MASTERY_THRESHOLD } from "@/lib/engine";
import { toCsv } from "./csv";
import type { MasteryRow, ProgressRow } from "./queries";

/** Mastery band of one heatmap cell. */
export type Band = "none" | "low" | "mid" | "high" | "mastered";

export function band(cell: MasteryRow | undefined): Band {
  if (!cell || cell.n_attempts === 0) return "none";
  if (cell.p_known >= MASTERY_THRESHOLD) return "mastered";
  if (cell.p_known >= 0.7) return "high";
  if (cell.p_known >= 0.4) return "mid";
  return "low";
}

export interface ConceptInfo {
  id: string;
  title: I18nText;
  chapterTitle: I18nText;
  order: number;
}

/** Concept id → title and position in the syllabus, from the catalog. */
export function conceptIndex(catalog: Catalog | null): Map<string, ConceptInfo> {
  const map = new Map<string, ConceptInfo>();
  let order = 0;
  for (const s of catalog?.subjects ?? [])
    for (const ch of s.chapters)
      for (const c of ch.concepts)
        map.set(c.id, { id: c.id, title: c.title, chapterTitle: ch.title, order: order++ });
  return map;
}

export interface Heatmap {
  /** Concepts anyone in the class has practised, in syllabus order. */
  concepts: string[];
  cell: (profileId: string, conceptId: string) => MasteryRow | undefined;
}

export function heatmap(mastery: MasteryRow[], concepts: Map<string, ConceptInfo>): Heatmap {
  const cells = new Map(mastery.map((m) => [`${m.profile_id}:${m.concept_id}`, m]));
  const ids = [...new Set(mastery.filter((m) => m.n_attempts > 0).map((m) => m.concept_id))];
  ids.sort(
    (a, b) =>
      (concepts.get(a)?.order ?? Number.MAX_SAFE_INTEGER) -
        (concepts.get(b)?.order ?? Number.MAX_SAFE_INTEGER) || a.localeCompare(b),
  );
  return { concepts: ids, cell: (p, c) => cells.get(`${p}:${c}`) };
}

export interface WeakConcept {
  conceptId: string;
  /** Learners who practised it and are below 0.4 after at least 3 answers. */
  struggling: number;
  practised: number;
  avgPKnown: number;
}

/** Concepts the class finds hardest: most learners struggling, then lowest average. */
export function weakConcepts(mastery: MasteryRow[], limit = 5): WeakConcept[] {
  const by = new Map<string, MasteryRow[]>();
  for (const m of mastery)
    if (m.n_attempts > 0) by.set(m.concept_id, [...(by.get(m.concept_id) ?? []), m]);
  return [...by.entries()]
    .map(([conceptId, rows]) => ({
      conceptId,
      struggling: rows.filter((r) => r.p_known < 0.4 && r.n_attempts >= 3).length,
      practised: rows.length,
      avgPKnown: rows.reduce((n, r) => n + r.p_known, 0) / rows.length,
    }))
    .filter((w) => w.struggling > 0 || w.avgPKnown < 0.5)
    .sort((a, b) => b.struggling - a.struggling || a.avgPKnown - b.avgPKnown)
    .slice(0, limit);
}

export const pct = (n: number, of: number) => (of > 0 ? Math.round((n / of) * 100) : null);

/** The class export: one row per learner, then one column per practised concept (P(known) %). */
export function classCsv(
  progress: ProgressRow[],
  mastery: MasteryRow[],
  concepts: Map<string, ConceptInfo>,
  title: (t: I18nText) => string,
): string {
  const map = heatmap(mastery, concepts);
  const header = [
    "Learner",
    "Grade",
    "Joined",
    "Last active",
    "Answers (7 days)",
    "Correct (7 days)",
    "Accuracy % (7 days)",
    "XP (7 days)",
    "Concepts practised",
    "Concepts mastered",
    ...map.concepts.map((c) => {
      const info = concepts.get(c);
      return info ? `${title(info.title)} (%)` : `${c} (%)`;
    }),
  ];
  const day = (iso: string | null) => (iso ? iso.slice(0, 10) : "");
  const rows = progress.map((p) => [
    p.nickname,
    p.grade_level,
    day(p.joined_at),
    day(p.last_active),
    p.answered_7d,
    p.correct_7d,
    pct(p.correct_7d, p.answered_7d),
    p.xp_7d,
    p.concepts_practised,
    p.concepts_mastered,
    ...map.concepts.map((c) => {
      const cell = map.cell(p.profile_id, c);
      return cell && cell.n_attempts > 0 ? Math.round(cell.p_known * 100) : null;
    }),
  ]);
  return toCsv(header, rows);
}
