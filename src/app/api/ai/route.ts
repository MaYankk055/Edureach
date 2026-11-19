import { handleAi } from "@/lib/ai/handler";
import { BurstLimiter } from "@/lib/ai/limits";
import { aiDeps, usageFor } from "@/lib/ai/server";
import { BodyTooLarge, readJsonLimited } from "@/lib/http";
import { errorName, log } from "@/lib/log";

// A photo (≤ 1.5 MB as base64) plus a short conversation.
const MAX_BODY = 1_600_000;

/**
 * AI tools endpoint (Phase 4). The browser sends the Supabase access token as a Bearer header
 * (ADR-0013); browsers never attach it on their own, so there is no CSRF exposure.
 */
const burst = new BurstLimiter(20, 60_000);

function clientKey(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

function bearer(request: Request) {
  const h = request.headers.get("authorization");
  return h?.startsWith("Bearer ") ? h.slice(7) : null;
}

const noStore = { "cache-control": "no-store" };

// The provider gives up after 28 s (two hedged models); leave room for auth, retrieval and saving.
export const maxDuration = 60;

export async function POST(request: Request) {
  if (!burst.allow(clientKey(request))) {
    return Response.json(
      { kind: "error", error: "too many requests; wait a minute" },
      { status: 429, headers: noStore },
    );
  }
  let body: unknown;
  try {
    body = await readJsonLimited(request, MAX_BODY);
  } catch (e) {
    return e instanceof BodyTooLarge
      ? Response.json(
          { kind: "error", error: "request too large" },
          { status: 413, headers: noStore },
        )
      : Response.json({ kind: "error", error: "invalid JSON" }, { status: 400, headers: noStore });
  }
  const started = Date.now();
  const tool = (body as { tool?: unknown })?.tool;
  try {
    const res = await handleAi(body, bearer(request), aiDeps(new URL(request.url).origin));
    const b = res.body as { kind?: string };
    log(res.status >= 500 ? "error" : "info", "ai.request", {
      tool: typeof tool === "string" ? tool.slice(0, 20) : null,
      status: res.status,
      kind: b.kind ?? null,
      ms: Date.now() - started,
    });
    return Response.json(res.body, { status: res.status, headers: noStore });
  } catch (e) {
    log("error", "ai.crash", { error: errorName(e), ms: Date.now() - started });
    return Response.json(
      { kind: "error", error: "something went wrong; try again" },
      { status: 500, headers: noStore },
    );
  }
}

export async function GET(request: Request) {
  const profileId = new URL(request.url).searchParams.get("profileId") ?? "";
  const res = await usageFor(bearer(request), profileId);
  if (!res.ok) return Response.json({ error: res.error }, { status: res.status, headers: noStore });
  return Response.json({ used: res.used, limit: res.limit }, { headers: noStore });
}
