import { readFileSync } from "node:fs";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { onboardGuest } from "./helpers";

const FIXTURE = join(process.cwd(), "e2e/fixtures/content");

async function serveFixture(page: Page) {
  await page.route("**/content/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^\/content\//, "");
    try {
      if (path.includes("..")) throw new Error("bad path");
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: readFileSync(join(FIXTURE, path), "utf8"),
      });
    } catch {
      await route.fulfill({ status: 404, body: "" });
    }
  });
}

async function scan(page: Page) {
  const r = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
  ).toEqual([]);
}

test.describe("AI tools as a guest (offline versions)", () => {
  test.use({ serviceWorkers: "block" });

  test.beforeEach(async ({ page }) => {
    await serveFixture(page);
    await onboardGuest(page, { grade: "Class 6" });
  });

  test("Ask Tutor answers from the lessons and links to them", async ({ page }) => {
    await page.goto("/tutor");
    await expect(page.getByRole("heading", { level: 1, name: "Ask Tutor" })).toBeVisible();
    await expect(page.getByText("AI help needs a grown-up's account")).toBeVisible();
    await page.getByRole("textbox", { name: "Your question" }).fill("What is a prime number?");
    await page.getByRole("button", { name: "Ask" }).click();
    await expect(page.getByText("Here is what your lessons say")).toBeVisible();
    const link = page.getByRole("link", { name: "Prime and composite numbers" }).first();
    await expect(link).toHaveAttribute("href", "/lesson?c=g6-maths-prime-numbers");
    await scan(page);
  });

  test("a question asked while lessons are still loading is answered once they arrive", async ({
    page,
  }) => {
    // Slow network: hold the chapter packs for 3 s.
    await page.route("**/content/chapters/**", async (route) => {
      await new Promise((r) => setTimeout(r, 3000));
      await route.fallback();
    });
    await page.goto("/tutor");
    await page.getByRole("textbox", { name: "Your question" }).fill("What is a prime number?");
    await page.getByRole("button", { name: "Ask" }).click();
    await expect(page.getByText("Loading your lessons…")).toBeVisible();
    await expect(page.getByText("Here is what your lessons say")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText("I couldn't find this")).toHaveCount(0);
  });

  test("Homework Help puts worked examples first", async ({ page }) => {
    await page.goto("/homework");
    await page.getByRole("textbox", { name: "Your question" }).fill("find all the factors of 18");
    await page.keyboard.press("Enter");
    await expect(page.getByText("Find all the factors of 18.").first()).toBeVisible();
  });

  test("Quiz Maker runs a quiz from the question bank", async ({ page }) => {
    await page.goto("/quiz");
    await expect(page.getByRole("heading", { level: 1, name: "Quiz Maker" })).toBeVisible();
    await page.getByRole("button", { name: "3", exact: true }).click();
    await page.getByRole("button", { name: "Start the quiz" }).click();
    await expect(page.getByText("Question 1 of 3")).toBeVisible();
    await scan(page);
  });

  test("Chapter Notes are built from the lessons, with flashcards", async ({ page }) => {
    await page.goto("/summary");
    await page.getByRole("button", { name: "Make notes" }).click();
    await expect(page.getByText("Made from your lessons")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Key points" })).toBeVisible();
    const card = page.getByRole("button", { name: /Find all the factors of 18\./ });
    await card.click();
    await expect(card).toContainText("The factors of 18 are 1, 2, 3, 6, 9 and 18.");
    await scan(page);
  });

  test("Photo Solve keeps the photo on the phone until AI help is available", async ({ page }) => {
    await page.goto("/photo");
    // A 1x1 PNG.
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    );
    await page
      .locator('input[type="file"]')
      .setInputFiles({ name: "q.png", mimeType: "image/png", buffer: png });
    await expect(page.getByRole("img", { name: "Photo of the question" })).toBeVisible();
    await page.getByRole("button", { name: "Save for later" }).click();
    await expect(page.getByText("Saved on this phone")).toBeVisible();
    await expect(page.getByRole("heading", { name: "1 photo waiting" })).toBeVisible();
    await scan(page);
  });
});

test("the AI endpoint rejects bad and unauthenticated requests", async ({ request }) => {
  const bad = await request.post("/api/ai", { data: { tool: "tutor" } });
  expect(bad.status()).toBe(400);
  const anon = await request.post("/api/ai", {
    data: {
      tool: "tutor",
      profileId: "10000000-0000-4000-8000-000000000001",
      lang: "en",
      messages: [{ role: "user", content: "What is a factor?" }],
    },
  });
  // 401 with Supabase configured (no token); 403 when the server has no Supabase keys.
  expect([401, 403]).toContain(anon.status());
  expect(anon.headers()["cache-control"]).toBe("no-store");
});

test("AI tools don't hang on a class with no published lessons", async ({ page }) => {
  // Every class has lessons now, so Class 10's are removed from the catalog for this test.
  // context.route also sees the service worker's requests, which page.route does not.
  await page.context().route("**/content/catalog.json", async (route) => {
    const res = await route.fetch();
    const catalog = (await res.json()) as {
      subjects: { grade: number; chapters?: unknown[] }[];
    };
    for (const s of catalog.subjects) if (s.grade === 10) s.chapters = [];
    await route.fulfill({ response: res, json: catalog });
  });
  await onboardGuest(page, { grade: "Class 10" });
  for (const path of ["/summary", "/quiz"]) {
    await page.goto(path);
    await expect(page.getByText("There are no lessons for your class yet.")).toBeVisible();
  }
});
