#!/usr/bin/env node
// Post-deploy smoke test (Phase 8). Read-only: it never signs in and never writes data.
//
//   BASE_URL=https://edureach-ai.vercel.app pnpm smoke
//
// Exits non-zero if any check fails. Runs in CI after every Vercel deployment
// (.github/workflows/smoke.yml) and can be run by hand against any URL.
const BASE = (process.env.BASE_URL ?? "http://localhost:3100").replace(/\/$/, "");

const results = [];
async function check(name, fn) {
  const started = Date.now();
  try {
    await fn();
    results.push({ check: name, ok: "✓", ms: Date.now() - started });
  } catch (e) {
    results.push({
      check: name,
      ok: "✗",
      ms: Date.now() - started,
      error: String(e?.message ?? e),
    });
  }
}
const get = (path, init) => fetch(`${BASE}${path}`, { redirect: "manual", ...init });
function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}

await check("start page loads with security headers", async () => {
  const r = await get("/");
  expect(r.status === 200, `status ${r.status}`);
  const csp = r.headers.get("content-security-policy") ?? "";
  expect(csp.includes("default-src 'self'"), "missing CSP");
  expect(r.headers.get("x-frame-options") === "DENY", "missing X-Frame-Options");
  if (BASE.startsWith("https://"))
    expect(!!r.headers.get("strict-transport-security"), "missing HSTS");
  expect((await r.text()).includes("EduReach"), "page has no EduReach text");
});

for (const path of ["/login", "/onboarding", "/privacy", "/terms", "/~offline"])
  await check(`${path} loads`, async () => {
    const r = await get(path);
    expect(r.status === 200, `status ${r.status}`);
  });

await check("PWA manifest and service worker", async () => {
  const m = await get("/manifest.webmanifest");
  expect(m.status === 200, `manifest ${m.status}`);
  const j = await m.json();
  expect(j.start_url === "/" && j.icons?.length > 0, "manifest incomplete");
  const sw = await get("/serwist/sw.js");
  expect(sw.status === 200, `sw.js ${sw.status}`);
});

await check("lesson catalog is published", async () => {
  const r = await get("/content/catalog.json");
  expect(r.status === 200, `status ${r.status}`);
  const c = await r.json();
  expect(c.subjects?.length > 0, "catalog has no subjects");
  const published = c.subjects.flatMap((s) =>
    s.chapters.flatMap((ch) => ch.concepts.filter((x) => x.published.length > 0)),
  );
  expect(published.length > 0, "no published lessons in the catalog");
});

await check("health: server configured and database reachable", async () => {
  const r = await get("/api/health");
  const j = await r.json();
  expect(r.status === 200 && j.ok, `health ${r.status} ${JSON.stringify(j)}`);
  expect(j.database === "ok", `database: ${j.database}`);
});

await check("AI endpoint refuses a request without sign-in", async () => {
  const r = await get("/api/ai", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      tool: "tutor",
      profileId: "00000000-0000-4000-8000-000000000000",
      lang: "en",
      grade: 6,
      messages: [{ role: "user", content: "What is a prime number?" }],
    }),
  });
  expect(r.status === 401, `expected 401, got ${r.status}`);
});

await check("AI endpoint refuses an oversized request", async () => {
  const r = await get("/api/ai", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ pad: "x".repeat(1_700_000) }),
  });
  expect(r.status === 413, `expected 413, got ${r.status}`);
});

console.table(results.map(({ error, ...r }) => ({ ...r, error: error ?? "" })));
const failed = results.filter((r) => r.ok !== "✓");
console.log(
  failed.length ? `${failed.length} check(s) failed on ${BASE}` : `All checks passed on ${BASE}`,
);
process.exit(failed.length ? 1 : 0);
