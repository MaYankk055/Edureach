import { readFileSync } from "node:fs";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { onboardGuest } from "./helpers";

const FIXTURE = join(process.cwd(), "e2e/fixtures/content");

type Q =
  | { type: "mcq"; body: { stem: string; options: { text: string; correct: boolean }[] } }
  | { type: "fill"; body: { stem: string; answer: string } };
const pack = JSON.parse(
  readFileSync(join(FIXTURE, "chapters/g6-maths-prime-time.en.json"), "utf8"),
) as {
  concepts: { questions: Q[] }[];
};
const QUESTIONS = pack.concepts.flatMap((c) => c.questions);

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

/** Answers the question on screen, right or wrong, using the fixture's answer key. */
async function answer(page: Page, right: boolean) {
  const form = page.locator("form").filter({ hasText: /Question \d+ of \d+/ });
  const text = await form.innerText();
  const q = QUESTIONS.find((x) => text.includes(x.body.stem.split("___")[0].trim()))!;
  expect(q, `question on screen: ${text.slice(0, 80)}`).toBeTruthy();
  if (q.type === "mcq") {
    const option = q.body.options.find((o) => o.correct === right)!;
    await form.getByRole("radio", { name: option.text, exact: true }).check();
  } else {
    await form.getByRole("textbox", { name: "Your answer" }).fill(right ? q.body.answer : "999");
  }
  await form.getByRole("button", { name: "Check my answer" }).click();
}

test.describe("learning engine (fixture content)", () => {
  test.use({ serviceWorkers: "block" });

  test("placement, practice, XP, mastery and badges", async ({ page }) => {
    await serveFixture(page);
    await onboardGuest(page, { grade: "Class 6" });

    // Home offers the placement check and a first lesson.
    await expect(page.getByRole("heading", { name: "For you" })).toBeVisible();
    await expect(page.getByText("Find your level")).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Next lesson.*Factors and multiples/ }),
    ).toBeVisible();
    await scan(page);

    // Placement: one question per concept, one try each.
    await page.getByRole("link", { name: "Find my level", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Find your level" })).toBeVisible();
    await page.getByRole("button", { name: "Start" }).click();
    await expect(page.getByText("Question 1 of 2")).toBeVisible();
    await answer(page, true);
    await page.getByRole("button", { name: "Next question" }).click();
    await answer(page, false);
    await expect(page.getByText(/^The answer is:/)).toBeVisible(); // no second try in placement
    await page.getByRole("button", { name: "See my result" }).click();
    await expect(page.getByRole("heading", { name: "You knew 1 of 2" })).toBeVisible();
    await expect(page.getByText("+20 XP")).toBeVisible();
    await expect(page.getByText("New badge: Found My Level")).toBeVisible();
    await expect(page.getByText("We suggest you start here:")).toBeVisible();

    // Practice the first concept until it is mastered.
    await page.goto("/practice?c=g6-maths-factors-multiples");
    await expect(page.getByRole("heading", { level: 1, name: "Practice" })).toBeVisible();
    for (let i = 0; i < 5; i++) {
      await answer(page, true);
      await expect(page.getByText("Correct!")).toBeVisible();
      await page.getByRole("button", { name: i < 4 ? "Next question" : "See my result" }).click();
    }
    await expect(page.getByRole("heading", { name: "5 of 5 right first time" })).toBeVisible();
    await expect(page.getByText("+10 XP")).toBeVisible();
    await expect(page.getByText("New badge: First Mastery")).toBeVisible();
    await expect(page.getByText("Mastered")).toBeVisible();
    await scan(page);

    // The subject page shows mastery; XP shows in the top bar.
    await page.goto("/courses/subject?key=cbse-6-maths");
    await expect(page.getByText("Mastered")).toBeVisible();
    await expect(page.getByText("80 XP")).toBeVisible(); // 20 + 25 + 10 + 25

    // Badges and progress.
    await page.goto("/badges");
    await expect(page.getByRole("heading", { level: 1, name: "My progress" })).toBeVisible();
    const earned = page.getByRole("listitem").filter({ hasText: "Earned" });
    await expect(earned).toHaveCount(2);
    await expect(page.getByRole("listitem").filter({ hasText: "7-Day Streak" })).toContainText(
      "1 of 7",
    );
    await scan(page);

    // Home now recommends the next concept and no longer offers placement.
    await page.goto("/home");
    await expect(page.getByText("Find your level")).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: /Next lesson.*Prime and composite numbers/ }),
    ).toBeVisible();
  });

  test("placement can be skipped from Home", async ({ page }) => {
    await serveFixture(page);
    await onboardGuest(page, { grade: "Class 6" });
    await page.getByRole("button", { name: "Not now" }).click();
    await expect(page.getByText("Find your level")).toHaveCount(0);
  });
});

test.describe("rewards left pending", () => {
  test.use({ serviceWorkers: "block" });

  test("a badge earned in a session that was left early is awarded on Home", async ({ page }) => {
    await serveFixture(page);
    await onboardGuest(page, { grade: "Class 6" });
    await page.goto("/practice?c=g6-maths-factors-multiples");
    for (let i = 0; i < 4; i++) {
      await answer(page, true);
      await page.getByRole("button", { name: "Next question" }).click();
    }
    await answer(page, true);
    await page.goto("/home"); // leave before "See my result"
    await page.goto("/badges");
    await expect(page.getByRole("listitem").filter({ hasText: "First Mastery" })).toContainText(
      "Earned",
    );
    await expect(page.getByText("25 XP")).toBeVisible(); // the badge's XP (the unfinished session gives none)
  });
});
