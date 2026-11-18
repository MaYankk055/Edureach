"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { ConceptRowLite, LessonRow, QuestionRow, ReviewQueueRow } from "./types";

/**
 * Reviewer queries (Phase 2 review queue). They run with the reviewer's own session, so RLS
 * decides what is visible: reviewers and admins see unpublished rows, nobody else does.
 */

export async function fetchRole(sb: SupabaseClient, userId: string): Promise<string | null> {
  const { data, error } = await sb.from("users").select("role").eq("id", userId).maybeSingle();
  if (error) throw error;
  return (data?.role as string | undefined) ?? null;
}

export interface ReviewItem {
  queue: ReviewQueueRow;
  lesson: LessonRow;
  concept: ConceptRowLite | null;
}

/** Open review items (oldest first) with their lesson and concept. */
export async function fetchOpenReviews(sb: SupabaseClient, limit = 50): Promise<ReviewItem[]> {
  const { data: queue, error } = await sb
    .from("review_queue")
    .select("id, entity_type, entity_id, reason, state, notes, created_at")
    .eq("state", "open")
    .eq("entity_type", "lesson")
    .order("created_at", { ascending: true })
    .limit(limit);
  if (error) throw error;
  if (!queue?.length) return [];

  const { data: lessons, error: lErr } = await sb
    .from("lessons")
    .select(
      "id, concept_id, lang, status, body, est_minutes, source_id, origin, machine_translated, version",
    )
    .in(
      "id",
      queue.map((q) => q.entity_id),
    );
  if (lErr) throw lErr;
  const conceptIds = [...new Set((lessons ?? []).map((l) => l.concept_id as string))];
  const { data: concepts, error: cErr } = await sb
    .from("concepts")
    .select("id, slug, title_i18n")
    .in("id", conceptIds);
  if (cErr) throw cErr;

  const lessonById = new Map((lessons ?? []).map((l) => [l.id as string, l as LessonRow]));
  const conceptById = new Map((concepts ?? []).map((c) => [c.id as string, c as ConceptRowLite]));
  return (queue as ReviewQueueRow[]).flatMap((q) => {
    const lesson = lessonById.get(q.entity_id);
    return lesson
      ? [{ queue: q, lesson, concept: conceptById.get(lesson.concept_id) ?? null }]
      : [];
  });
}

/** Questions of the same concept and language, reviewed together with the lesson. */
export async function fetchReviewQuestions(
  sb: SupabaseClient,
  lesson: Pick<LessonRow, "concept_id" | "lang">,
): Promise<QuestionRow[]> {
  const { data, error } = await sb
    .from("questions")
    .select("id, concept_id, lang, type, body, difficulty, status")
    .eq("concept_id", lesson.concept_id)
    .eq("lang", lesson.lang)
    .neq("status", "rejected")
    .order("difficulty", { ascending: true });
  if (error) throw error;
  return (data ?? []) as QuestionRow[];
}

export async function decideReview(
  sb: SupabaseClient,
  queueId: string,
  decision: "approved" | "rejected",
  notes: string,
): Promise<void> {
  const { error } = await sb.rpc("review_decide", {
    p_queue: queueId,
    p_decision: decision,
    p_notes: notes || null,
  });
  if (error) throw error;
}
