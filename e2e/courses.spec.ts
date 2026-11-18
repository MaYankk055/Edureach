import { readFileSync } from "node:fs";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { onboardGuest } from "./helpers";

const FIXTURE = join(process.cwd(), "e2e/fixtures/content");

async function scan(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
  ).toEqual([]);
}

/** Serves the fixture packs (one concept published in English and Hindi) instead of /content. */
async function serveFixture(page: Page) {
  await page.route("**/content/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^\/content\//, "");
    try {
      if (path.includes("..")) throw new Error("bad path");
      const body = readFileSync(join(FIXTURE, path), "utf8");
      await route.fulfill({ status: 200, contentType: "application/json", body });
    } catch {
      await route.fulfill({ status: 404, body: "" });
    }
  });
}

test.describe("lesson player (fixture content)", () => {
  // page.route can't see requests answered by the service worker, so block it here.
  test.use({ serviceWorkers: "block" });

  test("a learner opens a lesson, takes the check and sees progress", async ({ page }) => {
    await serveFixture(page);
    await onboardGuest(page, { grade: "Class 6" });
    await page.goto("/courses");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Courses");
    await expect(page.getByRole("button", { name: "Class 6" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.getByRole("link", { name: /Mathematics.*2 lessons ready/ }).click();

    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mathematics");
    await expect(page.getByRole("heading", { level: 2, name: "Prime time" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Prime and composite numbers/ })).toBeVisible();
    await page.getByRole("link", { name: /Factors and multiples/ }).click();

    await expect(page).toHaveURL(/\/lesson\?c=g6-maths-factors-multiples/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Factors and multiples");
    await expect(
      page.getByRole("img", { name: "18 squares arranged as 3 rows of 6" }),
    ).toBeVisible();
    await expect(page.getByText("Checked by E2E fixture on 2026-11-18.")).toBeVisible();
    // Invalid nesting breaks hydration (React only warns about it in development builds).
    await expect(page.locator("p p, p div, p ul, p ol")).toHaveCount(0);
    await scan(page);
    await page.getByRole("button", { name: "Start the check" }).click();

    // Question 1: right first time.
    await expect(page.getByText("Question 1 of 3")).toBeVisible();
    await page.getByRole("radio", { name: "5", exact: true }).check();
    await page.getByRole("button", { name: "Check my answer" }).click();
    await expect(page.getByText("Correct!")).toBeVisible();
    await page.getByRole("button", { name: "Next question" }).click();

    // Question 2: wrong, then the hint, then right.
    await page.getByRole("radio", { name: "27", exact: true }).check();
    await page.getByRole("button", { name: "Check my answer" }).click();
    await expect(page.getByText("Not quite. Try once more.")).toBeVisible();
    await page.getByRole("radio", { name: "35", exact: true }).check();
    await page.getByRole("button", { name: "Check again" }).click();
    await expect(page.getByText("Correct!")).toBeVisible();
    await page.getByRole("button", { name: "Next question" }).click();

    // Question 3: typed answer.
    await page.getByRole("textbox", { name: "Your answer" }).fill("6");
    await page.getByRole("button", { name: "Check my answer" }).click();
    await expect(page.getByText("Correct!")).toBeVisible();
    await scan(page);
    await page.getByRole("button", { name: "See my result" }).click();

    await expect(
      page.getByRole("heading", { name: "You got 2 of 3 right first time" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Practise 2 more questions" }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Practice" })).toBeVisible();
    await expect(page.getByText("Question 1 of 2")).toBeVisible();

    await page.goto("/courses/subject?key=cbse-6-maths");
    await expect(page.getByText("Done · 2 of 3")).toBeVisible();
  });

  test("Hindi lesson accepts an answer typed with Devanagari digits", async ({ page }) => {
    await serveFixture(page);
    await onboardGuest(page, { lang: "हिन्दी", name: "आशा", grade: "कक्षा 6" });
    await page.goto("/lesson?c=g6-maths-factors-multiples");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("गुणनखंड और गुणज");
    await page.getByRole("button", { name: "जाँच शुरू करो" }).click();
    await page.getByRole("radio", { name: "5", exact: true }).check();
    await page.getByRole("button", { name: "मेरा उत्तर जाँचो" }).click();
    await page.getByRole("button", { name: "अगला प्रश्न" }).click();
    await page.getByRole("radio", { name: "35", exact: true }).check();
    await page.getByRole("button", { name: "मेरा उत्तर जाँचो" }).click();
    await page.getByRole("button", { name: "अगला प्रश्न" }).click();
    await page.getByRole("textbox", { name: "तुम्हारा उत्तर" }).fill("६");
    await page.getByRole("button", { name: "मेरा उत्तर जाँचो" }).click();
    await expect(page.getByText("सही!")).toBeVisible();
  });
});

test("real catalog: the class's subjects load, and Courses reopens offline", async ({
  page,
  context,
}) => {
  await onboardGuest(page, { grade: "Class 6" });
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r));
    }
  });
  await page.goto("/courses");
  // Whether a lesson shows as ready depends on what reviewers have approved, so check structure.
  const maths = page.getByRole("link", { name: /Mathematics/ });
  await expect(maths).toBeVisible();
  await expect(page.getByText("Social Science")).toBeVisible();
  await scan(page);
  await maths.click();
  await expect(page.getByRole("heading", { level: 2, name: "Prime time" })).toBeVisible();

  await context.setOffline(true);
  await page.goto("/courses");
  await expect(page.getByRole("link", { name: /Mathematics/ })).toBeVisible();
  await context.setOffline(false);
});
