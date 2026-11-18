"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { LearnerWeekRow } from "./week";

/**
 * Supabase calls for the teacher, parent, Class Board and admin screens. They run with the
 * user's own session, so RLS and the RPCs' own checks decide what is visible
 * (supabase/migrations/20261122000000_roles.sql; tested in rls.test.ts).
 */

export interface ClassRow {
  id: string;
  name: string;
  join_code: string;
  grade_level: number | null;
  created_at: string;
}

export interface ProgressRow {
  profile_id: string;
  nickname: string;
  avatar: string;
  grade_level: number | null;
  joined_at: string;
  last_active: string | null;
  answered_7d: number;
  correct_7d: number;
  xp_7d: number;
  concepts_practised: number;
  concepts_mastered: number;
}

export interface MasteryRow {
  profile_id: string;
  concept_id: string;
  p_known: number;
  n_attempts: number;
}

export interface AssignmentRow {
  id: string;
  class_id: string;
  title: string;
  chapter_key: string | null;
  concept_ids: string[];
  due_on: string | null;
  created_at: string;
}

export interface AssignmentProgressRow {
  profile_id: string;
  answered: number;
  correct: number;
  last_at: string | null;
}

export interface BoardRow {
  nickname: string;
  avatar: string;
  xp_7d: number;
  is_mine: boolean;
}

export interface MyClassRow {
  class_id: string;
  name: string;
  teacher_name: string;
  joined_at: string;
}

function must<T>({ data, error }: { data: T | null; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data as T;
}

export async function listMyTeachingClasses(sb: SupabaseClient, teacherId: string) {
  return must<ClassRow[]>(
    await sb
      .from("classes")
      .select("id, name, join_code, grade_level, created_at")
      .eq("teacher_id", teacherId)
      .order("created_at", { ascending: true }),
  );
}

export async function getClass(sb: SupabaseClient, classId: string) {
  return must<ClassRow | null>(
    await sb
      .from("classes")
      .select("id, name, join_code, grade_level, created_at")
      .eq("id", classId)
      .maybeSingle(),
  );
}

export async function createClass(sb: SupabaseClient, name: string, grade: number | null) {
  return must<ClassRow>(await sb.rpc("create_class", { p_name: name, p_grade: grade }).single());
}

export async function newJoinCode(sb: SupabaseClient, classId: string) {
  return must<string>(await sb.rpc("new_join_code", { p_class: classId }));
}

export async function classProgress(sb: SupabaseClient, classId: string) {
  return must<ProgressRow[]>(await sb.rpc("class_progress", { p_class: classId }));
}

export async function classMastery(sb: SupabaseClient, profileIds: string[]) {
  if (profileIds.length === 0) return [];
  return must<MasteryRow[]>(
    await sb
      .from("mastery")
      .select("profile_id, concept_id, p_known, n_attempts")
      .in("profile_id", profileIds),
  );
}

export async function removeMember(sb: SupabaseClient, classId: string, profileId: string) {
  must(await sb.from("class_members").delete().eq("class_id", classId).eq("profile_id", profileId));
}

export async function listAssignments(sb: SupabaseClient, classIds: string[]) {
  if (classIds.length === 0) return [];
  return must<AssignmentRow[]>(
    await sb
      .from("assignments")
      .select("id, class_id, title, chapter_key, concept_ids, due_on, created_at")
      .in("class_id", classIds)
      .order("created_at", { ascending: false }),
  );
}

export async function createAssignment(
  sb: SupabaseClient,
  a: Pick<AssignmentRow, "class_id" | "title" | "chapter_key" | "concept_ids" | "due_on">,
) {
  return must<AssignmentRow>(await sb.from("assignments").insert(a).select().single());
}

export async function deleteAssignment(sb: SupabaseClient, id: string) {
  must(await sb.from("assignments").delete().eq("id", id));
}

export async function assignmentProgress(sb: SupabaseClient, id: string) {
  return must<AssignmentProgressRow[]>(await sb.rpc("assignment_progress", { p_assignment: id }));
}

export async function classBoard(sb: SupabaseClient, classId: string, profileId?: string) {
  return must<BoardRow[]>(
    await sb.rpc("class_board", { p_class: classId, p_profile: profileId ?? null }),
  );
}

export async function myClasses(sb: SupabaseClient, profileId: string) {
  return must<MyClassRow[]>(await sb.rpc("my_classes", { p_profile: profileId }));
}

export async function joinClass(sb: SupabaseClient, code: string, profileId: string) {
  return must<string>(await sb.rpc("join_class", { p_code: code, p_profile: profileId }));
}

export async function leaveClass(sb: SupabaseClient, classId: string, profileId: string) {
  return removeMember(sb, classId, profileId);
}

export async function setBoardOptIn(sb: SupabaseClient, profileId: string, optIn: boolean) {
  must(await sb.from("profiles").update({ leaderboard_opt_in: optIn }).eq("id", profileId));
}

export async function boardOptIn(sb: SupabaseClient, profileId: string) {
  const row = must<{ leaderboard_opt_in: boolean } | null>(
    await sb.from("profiles").select("leaderboard_opt_in").eq("id", profileId).maybeSingle(),
  );
  return row?.leaderboard_opt_in ?? false;
}

export async function learnerWeek(sb: SupabaseClient, profileId: string) {
  const rows = must<LearnerWeekRow[]>(await sb.rpc("learner_week", { p_profile: profileId }));
  return rows[0] ?? null;
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

export interface AdminOverview {
  users_by_role: Record<string, number>;
  profiles: number;
  profiles_consented: number;
  classes: number;
  attempts_7d: number;
  active_learners_7d: number;
  ai_requests_today: number;
  ai_requests_7d: number;
  ai_by_model_7d: { model: string; answers: number; tokens_in: number; tokens_out: number }[];
  feedback_7d: number;
  reports_7d: number;
  review_open: number;
}

export async function adminOverview(sb: SupabaseClient) {
  return must<AdminOverview>(await sb.rpc("admin_overview"));
}

export interface UserRow {
  id: string;
  email: string | null;
  display_name: string | null;
  role: string;
  created_at: string;
}

export async function searchUsers(sb: SupabaseClient, term: string) {
  let query = sb
    .from("users")
    .select("id, email, display_name, role, created_at")
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(50);
  const t = term.trim().replace(/[%,()]/g, "");
  if (t) query = query.or(`email.ilike.%${t}%,display_name.ilike.%${t}%`);
  return must<UserRow[]>(await query);
}

export async function setUserRole(sb: SupabaseClient, userId: string, role: string) {
  must(await sb.from("users").update({ role }).eq("id", userId));
}

export interface FlagRow {
  key: string;
  enabled: boolean;
}

export async function listFlags(sb: SupabaseClient) {
  return must<FlagRow[]>(await sb.from("feature_flags").select("key, enabled").order("key"));
}

export async function setFlag(sb: SupabaseClient, key: string, enabled: boolean) {
  must(await sb.from("feature_flags").update({ enabled }).eq("key", key));
}

export interface FeedbackRow {
  id: string;
  target_type: string;
  rating: number | null;
  report_reason: string | null;
  comment: string | null;
  created_at: string;
}

export async function recentFeedback(sb: SupabaseClient) {
  return must<FeedbackRow[]>(
    await sb
      .from("feedback")
      .select("id, target_type, rating, report_reason, comment, created_at")
      .order("created_at", { ascending: false })
      .limit(30),
  );
}

export interface CoverageRowLite {
  grade_level: number;
  subject_code: string;
  lang: string;
  concepts: number;
  lessons_published: number;
  lessons_pending: number;
}

export async function coverage(sb: SupabaseClient) {
  return must<CoverageRowLite[]>(await sb.rpc("content_coverage"));
}
