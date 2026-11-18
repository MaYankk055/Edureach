import { log } from "@/lib/log";

/**
 * Health check for uptime monitors and the post-deploy smoke test. Reports whether the server is
 * configured and whether Supabase answers. No secrets or user data in the reply.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let database: "ok" | "unreachable" | "not configured" = "not configured";
  if (url && anon) {
    try {
      // The public grades table: tiny, readable by anyone, exercises PostgREST and Postgres.
      const res = await fetch(`${url}/rest/v1/grades?select=level&limit=1`, {
        headers: { apikey: anon, authorization: `Bearer ${anon}` },
        signal: AbortSignal.timeout(8000),
        cache: "no-store",
      });
      database = res.ok ? "ok" : "unreachable";
    } catch {
      database = "unreachable";
    }
  }
  const ai = process.env.AI_PROVIDER ?? "mock";
  const ok = database !== "unreachable";
  if (!ok) log("warn", "health.degraded", { database });
  return Response.json(
    {
      ok,
      database,
      ai,
      commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local",
      region: process.env.VERCEL_REGION ?? "local",
    },
    { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}
