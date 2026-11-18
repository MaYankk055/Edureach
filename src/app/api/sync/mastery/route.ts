import { z } from "zod";
import { BurstLimiter } from "@/lib/ai/limits";
import { authCheck, serviceClient } from "@/lib/ai/server";
import { readJsonLimited } from "@/lib/http";
import { errorName, log } from "@/lib/log";
import { recomputeMastery, type AttemptWithParams } from "@/lib/offline/mastery-server";

/**
 * Recomputes a learner's mastery after their attempts were synced (Phase 5, ADR-0010).
 * Same ownership + consent check as the AI endpoint; writes with the service key.
 */
const Body = z.object({ profileId: z.uuid() });
const noStore = { "cache-control": "no-store" };
// Recomputing replays every attempt: cap how often one client can ask (the app asks after a sync,
// at most every couple of minutes).
const burst = new BurstLimiter(10, 60_000);

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!burst.allow(ip))
    return Response.json({ error: "too many requests" }, { status: 429, headers: noStore });
  const parsed = Body.safeParse(await readJsonLimited(request, 1024).catch(() => null));
  if (!parsed.success)
    return Response.json({ error: "invalid request" }, { status: 400, headers: noStore });
  const h = request.headers.get("authorization");
  const auth = await authCheck.learner(
    h?.startsWith("Bearer ") ? h.slice(7) : null,
    parsed.data.profileId,
  );
  if (!auth.ok)
    return Response.json({ error: auth.error }, { status: auth.status, headers: noStore });
  const db = serviceClient()!;
  const started = Date.now();

  const updated = await recomputeMastery(
    {
      async attempts(profileId) {
        const out: AttemptWithParams[] = [];
        for (let from = 0; ; from += 1000) {
          const { data, error } = await db
            .from("attempts")
            .select(
              "id, question_id, correct, context, answered_at, questions!inner(concept_id, concepts!inner(bkt_p_init, bkt_p_transit, bkt_p_slip, bkt_p_guess))",
            )
            .eq("profile_id", profileId)
            .order("answered_at", { ascending: true })
            .range(from, from + 999);
          if (error) throw new Error(error.message);
          for (const r of data ?? []) {
            const q = r.questions as unknown as {
              concept_id: string;
              concepts: {
                bkt_p_init: number;
                bkt_p_transit: number;
                bkt_p_slip: number;
                bkt_p_guess: number;
              };
            };
            out.push({
              id: r.id,
              question_id: r.question_id,
              concept_id: q.concept_id,
              correct: r.correct,
              context: r.context,
              answered_at: r.answered_at,
              ...q.concepts,
            });
          }
          if (!data || data.length < 1000) break;
        }
        return out;
      },
      async upsertMastery(rows) {
        const { error } = await db
          .from("mastery")
          .upsert(rows, { onConflict: "profile_id,concept_id" });
        if (error) throw new Error(error.message);
      },
    },
    parsed.data.profileId,
  ).catch((e: unknown) => {
    log("error", "mastery.crash", { error: errorName(e), ms: Date.now() - started });
    return null;
  });
  if (updated === null)
    return Response.json({ error: "could not update mastery" }, { status: 500, headers: noStore });
  log("info", "mastery.recompute", { concepts: updated, ms: Date.now() - started });
  return Response.json({ updated }, { headers: noStore });
}
