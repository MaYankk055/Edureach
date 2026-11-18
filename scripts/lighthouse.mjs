#!/usr/bin/env node
// Lighthouse on throttled mobile (Phase 7 exit criterion: every category ≥ 90).
//
//   pnpm build && pnpm start -p 3100      # in another terminal
//   pnpm lighthouse                       # BASE_URL=http://localhost:3100 by default
//
// Uses Lighthouse's default mobile profile (Moto G Power, slow 4G, 4× CPU) with devtools
// throttling, which slows the real page load. Lighthouse's default "simulated" mode estimates
// LCP from the request graph and swings by ±10 points on a busy laptop; see the Phase 7 report.
// Learner pages need a learner on the phone, so a guest is onboarded first in a throwaway Chrome
// profile that Lighthouse then reuses.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const MIN = Number(process.env.LH_MIN ?? 90);
const CHROME =
  process.env.CHROME_PATH ??
  (process.platform === "darwin"
    ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    : undefined);

const GUEST_PAGES = ["/", "/login", "/onboarding", "/privacy", "/teach"];
const LEARNER_PAGES = ["/home", "/courses", "/practice", "/badges", "/downloads", "/settings"];

const work = mkdtempSync(join(tmpdir(), "edureach-lh-"));
const profile = join(work, "chrome");

async function onboard() {
  const ctx = await chromium.launchPersistentContext(profile, {
    channel: CHROME ? undefined : "chrome",
    executablePath: CHROME,
    headless: true,
    viewport: { width: 412, height: 823 },
  });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/login`);
  await page.getByRole("button", { name: /Start without an account/ }).click();
  await page.getByRole("radio", { name: "English" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("textbox").fill("Asha");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("radio").first().click();
  await page.getByRole("radio", { name: "Class 6" }).click();
  await page.getByRole("button", { name: /CBSE/ }).click();
  await page.getByRole("button", { name: /No PIN/ }).click();
  await page.getByRole("button", { name: /don't have one/ }).click();
  await page.waitForURL(/\/home$/);
  await page.goto(`${BASE}/courses`);
  await page.waitForTimeout(1500);
  await ctx.close();
}

function audit(path, withProfile) {
  const out = join(work, "report.json");
  const flags = ["--headless=new", ...(withProfile ? [`--user-data-dir=${profile}`] : [])];
  execFileSync(
    "npx",
    [
      "-y",
      "lighthouse@12.8.2",
      `${BASE}${path}`,
      "--quiet",
      "--throttling-method=devtools",
      ...(withProfile ? ["--disable-storage-reset"] : []),
      `--chrome-flags=${flags.join(" ")}`,
      "--output=json",
      `--output-path=${out}`,
    ],
    { stdio: "ignore", env: { ...process.env, ...(CHROME ? { CHROME_PATH: CHROME } : {}) } },
  );
  const r = JSON.parse(readFileSync(out, "utf8"));
  const scores = Object.fromEntries(
    Object.entries(r.categories).map(([k, v]) => [k, Math.round(v.score * 100)]),
  );
  return { path, ...scores, lcp: r.audits["largest-contentful-paint"].displayValue };
}

let failed = false;
try {
  const rows = GUEST_PAGES.map((p) => audit(p, false));
  await onboard();
  rows.push(...LEARNER_PAGES.map((p) => audit(p, true)));
  console.table(rows);
  for (const r of rows)
    for (const k of ["performance", "accessibility", "best-practices", "seo"])
      if (r[k] < MIN) {
        failed = true;
        console.error(`${r.path}: ${k} ${r[k]} < ${MIN}`);
      }
} finally {
  rmSync(work, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
