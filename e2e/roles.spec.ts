import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Route } from "@playwright/test";

/**
 * Phase 6: teacher dashboard and CSV export (exit criterion). Supabase is replaced at the network
 * layer: the browser gets a signed-in teacher session and canned PostgREST answers, so the test
 * covers the screens and the export file. The database rules themselves are tested in
 * src/lib/roles/rls.test.ts and supabase/tests/roles.test.sql.
 */
const FIXTURE = join(process.cwd(), "e2e/fixtures/content");
const TEACHER = "00000000-0000-4000-8000-0000000000e1";
const CLASS = "20000000-0000-4000-8000-0000000000e1";
const ASHA = "10000000-0000-4000-8000-0000000000e1";
const RAVI = "10000000-0000-4000-8000-0000000000e2";
const HALVES = "3cb03cf4-e1dc-5394-8bcd-b3ab1da32b5b"; // g4 "Halves and quarters"
const GROUP = "681b7bea-79e1-5871-b38c-6ef75005c4f6"; // g4 "Fraction of a group"

/** The Supabase URL the app was built with (only the URL, never keys). */
function supabaseUrl(): string | null {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL) return process.env.NEXT_PUBLIC_SUPABASE_URL;
  const file = join(process.cwd(), ".env.local");
  if (!existsSync(file)) return null;
  const m = readFileSync(file, "utf8").match(/^NEXT_PUBLIC_SUPABASE_URL=(.+)$/m);
  return m ? m[1].trim().replace(/^["']|["']$/g, "") : null;
}

const b64url = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");

async function signInAsTeacher(page: Page, url: string) {
  const ref = new URL(url).hostname.split(".")[0];
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const user = {
    id: TEACHER,
    aud: "authenticated",
    role: "authenticated",
    email: "teacher@example.test",
    app_metadata: { provider: "email" },
    user_metadata: {},
    created_at: "2026-11-01T00:00:00Z",
  };
  const token = `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url({ sub: TEACHER, exp, role: "authenticated", aud: "authenticated" })}.sig`;
  const session = {
    access_token: token,
    refresh_token: "e2e-refresh",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: exp,
    user,
  };
  await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [
    `sb-${ref}-auth-token`,
    JSON.stringify(session),
  ] as const);
  return user;
}

const progress = [
  {
    profile_id: ASHA,
    nickname: "Asha",
    avatar: "sun",
    grade_level: 4,
    joined_at: "2026-11-02T05:00:00Z",
    last_active: "2026-11-18T05:00:00Z",
    answered_7d: 8,
    correct_7d: 6,
    xp_7d: 60,
    concepts_practised: 2,
    concepts_mastered: 1,
  },
  {
    profile_id: RAVI,
    nickname: "Ravi, Jr",
    avatar: "moon",
    grade_level: 4,
    joined_at: "2026-11-03T05:00:00Z",
    last_active: null,
    answered_7d: 0,
    correct_7d: 0,
    xp_7d: 0,
    concepts_practised: 1,
    concepts_mastered: 0,
  },
];
const mastery = [
  { profile_id: ASHA, concept_id: HALVES, p_known: 0.97, n_attempts: 5 },
  { profile_id: ASHA, concept_id: GROUP, p_known: 0.55, n_attempts: 3 },
  { profile_id: RAVI, concept_id: GROUP, p_known: 0.2, n_attempts: 4 },
];
const cls = {
  id: CLASS,
  name: "Class 4A",
  join_code: "KQ7M2X",
  grade_level: 4,
  created_at: "2026-11-01T05:00:00Z",
};

/** Context-level routes: once the service worker controls the page, it makes these requests. */
async function mockSupabase(page: Page, url: string, user: object) {
  const json = (route: Route, body: unknown) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  const one = (route: Route, row: unknown) =>
    (route.request().headers()["accept"] ?? "").includes("vnd.pgrst.object")
      ? json(route, row)
      : json(route, [row]);
  const created: unknown[] = [];

  await page.context().route(`${url}/auth/v1/**`, (route) => json(route, user));
  await page.context().route(`${url}/rest/v1/**`, async (route) => {
    const u = new URL(route.request().url());
    const path = u.pathname.replace("/rest/v1/", "");
    if (path === "users") return one(route, { role: "teacher" });
    if (path === "classes" && u.searchParams.get("id")) return one(route, cls);
    if (path === "classes") return json(route, [cls, ...created]);
    if (path === "rpc/class_progress") return json(route, progress);
    if (path === "mastery") return json(route, mastery);
    if (path === "assignments") return json(route, []);
    if (path === "rpc/create_class") {
      const body = route.request().postDataJSON() as { p_name: string; p_grade: number | null };
      const row = { ...cls, id: CLASS.replace("e1", "e9"), name: body.p_name, join_code: "ABCD23" };
      created.push(row);
      return one(route, row);
    }
    if (path === "profiles") return json(route, []);
    return json(route, []);
  });
  await page.context().route("**/content/**", async (route) => {
    const p = new URL(route.request().url()).pathname.replace(/^\/content\//, "");
    try {
      if (p.includes("..")) throw new Error("bad path");
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: readFileSync(join(FIXTURE, p), "utf8"),
      });
    } catch {
      await route.fulfill({ status: 404, body: "" });
    }
  });
}

test.describe("teacher dashboard", () => {
  const url = supabaseUrl();
  test.skip(!url, "the build has no Supabase URL, so the teacher screens are disabled");

  test.beforeEach(async ({ page }) => {
    const user = await signInAsTeacher(page, url!);
    await mockSupabase(page, url!, user);
  });

  test("create a class, open it, see the heatmap and export CSV", async ({ page }) => {
    await page.goto("/teach");
    await expect(page.getByRole("heading", { name: "My classes", level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: /Class 4A/ })).toBeVisible();

    await page.getByLabel(/Class name/).fill("Class 5B");
    await page.getByRole("button", { name: "Create class" }).click();
    await expect(page.getByRole("status")).toContainText("Class code: ABCD23");
    // Wait for the list to reload with the new class before navigating away.
    await expect(page.getByRole("link", { name: /Class 5B/ })).toBeVisible();

    await page.getByRole("link", { name: /Class 4A/ }).click();
    await expect(page).toHaveURL(/\/teach\/class\?id=/);
    await expect(page.getByTestId("join-code")).toHaveText("KQ7M2X");
    await expect(page.getByRole("rowheader", { name: /Asha/ }).first()).toBeVisible();

    const heat = page.getByTestId("heatmap");
    await expect(heat.getByRole("columnheader", { name: "Halves and quarters" })).toBeVisible();
    await expect(heat.getByRole("cell", { name: /97.*Mastered/ })).toBeVisible();
    await expect(page.getByText(/Fraction of a group/).last()).toBeVisible(); // weak topic

    if (process.env.SHOTS)
      await page.screenshot({
        path: `docs/reports/phase-6/teacher-class-${test.info().project.name}.png`,
        fullPage: true,
      });
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Download CSV" }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^class-4a-\d{4}-\d{2}-\d{2}\.csv$/);
    const csv = readFileSync((await download.path())!, "utf8").replace(/^﻿/, "");
    const lines = csv.trim().split("\r\n");
    expect(lines[0]).toBe(
      "Learner,Grade,Joined,Last active,Answers (7 days),Correct (7 days),Accuracy % (7 days),XP (7 days),Concepts practised,Concepts mastered,Halves and quarters (%),Fraction of a group (%)",
    );
    expect(lines[1]).toBe("Asha,4,2026-11-02,2026-11-18,8,6,75,60,2,1,97,55");
    expect(lines[2]).toBe('"Ravi, Jr",4,2026-11-03,,0,0,,0,1,0,,20');
  });

  test("class page has no accessibility violations", async ({ page }) => {
    await page.goto(`/teach/class?id=${CLASS}`);
    await expect(page.getByTestId("heatmap")).toBeVisible();
    const r = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(
      r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
    ).toEqual([]);
  });

  test("a guest sees the sign-in prompt, not the dashboard", async ({ browser }) => {
    const page = await browser.newPage();
    await page.goto("/teach");
    await expect(page.getByText("Please sign in to see this page.")).toBeVisible();
    await page.close();
  });
});
