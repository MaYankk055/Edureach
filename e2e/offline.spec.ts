import { readFileSync } from "node:fs";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { onboardGuest } from "./helpers";

const FIXTURE = join(process.cwd(), "e2e/fixtures/content");
type Q =
  | { type: "mcq"; body: { stem: string; options: { text: string; correct: boolean }[] } }
  | { type: "fill"; body: { stem: string; answer: string } };
const QUESTIONS = (
  JSON.parse(readFileSync(join(FIXTURE, "chapters/g6-maths-prime-time.en.json"), "utf8")) as {
    concepts: { questions: Q[] }[];
  }
).concepts.flatMap((c) => c.questions);

/**
 * Serves the fixture to the page and to the service worker (context-level routing). Routed
 * requests bypass setOffline(), so while "offline" the route refuses them like a real network
 * would: anything shown offline must come from the phone's own caches.
 */
let offline = false;
async function setOffline(context: BrowserContext, value: boolean) {
  offline = value;
  await context.setOffline(value);
}

async function serveFixture(context: BrowserContext) {
  offline = false;
  await context.route("**/content/**", async (route) => {
    if (offline) return route.abort("internetdisconnected");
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

async function swReady(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r));
    }
  });
}

async function answerRight(page: Page) {
  const form = page.locator("form").filter({ hasText: /Question \d+ of \d+/ });
  const text = await form.innerText();
  const q = QUESTIONS.find((x) => text.includes(x.body.stem.split("___")[0].trim()))!;
  if (q.type === "mcq")
    await form
      .getByRole("radio", { name: q.body.options.find((o) => o.correct)!.text, exact: true })
      .check();
  else await form.getByRole("textbox", { name: "Your answer" }).fill(q.body.answer);
  await form.getByRole("button", { name: "Check my answer" }).click();
}

test("airplane mode: a downloaded subject works fully offline", async ({ page, context }) => {
  await serveFixture(context);
  await onboardGuest(page, { grade: "Class 6" });
  await swReady(page);

  await page.goto("/downloads");
  await expect(page.getByRole("heading", { level: 1, name: "Downloads" })).toBeVisible();
  const maths = page.getByRole("listitem").filter({ hasText: "Mathematics" });
  await expect(maths).toContainText("1 chapter");
  await maths.getByRole("button", { name: "Save for offline" }).click();
  await expect(maths).toContainText("Saved on this phone");
  const a11y = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(a11y.violations.map((v) => v.id)).toEqual([]);
  await page.goto("/courses");
  await expect(page.getByText("Saved for offline")).toBeVisible();

  // ---- airplane mode ----
  await setOffline(context, true);
  // A lesson never opened before: it must come from the download.
  await page.goto("/lesson?c=g6-maths-prime-numbers");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Prime and composite numbers");
  await page.getByRole("button", { name: "Start the check" }).click();
  for (let i = 0; i < 3; i++) {
    await answerRight(page);
    await page.getByRole("button", { name: i < 2 ? "Next question" : "See my result" }).click();
  }
  await expect(
    page.getByRole("heading", { name: "You got 3 of 3 right first time" }),
  ).toBeVisible();

  await page.goto("/courses/subject?key=cbse-6-maths");
  await expect(page.getByText("Done · 3 of 3")).toBeVisible();
  await page.goto("/tutor");
  await expect(page.getByText("You're offline")).toBeVisible();
  await page.getByRole("textbox", { name: "Your question" }).fill("what is a prime number");
  await page.getByRole("button", { name: "Ask" }).click();
  await expect(
    page.getByRole("link", { name: "Prime and composite numbers" }).first(),
  ).toBeVisible();
  await page.goto("/practice?c=g6-maths-prime-numbers");
  await expect(page.getByText("Question 1 of")).toBeVisible();
  await setOffline(context, false);

  // Removing the download frees the space.
  await page.goto("/downloads");
  await page
    .getByRole("listitem")
    .filter({ hasText: "Mathematics" })
    .getByRole("button", { name: "Remove" })
    .click();
  await expect(
    page
      .getByRole("listitem")
      .filter({ hasText: "Mathematics" })
      .getByRole("button", { name: "Save for offline" }),
  ).toBeVisible();
});

test("offline without a download explains how to get the lesson", async ({ page, context }) => {
  await serveFixture(context);
  await onboardGuest(page, { grade: "Class 6" });
  await swReady(page);
  await page.goto("/courses"); // the catalog is cached, packs are not
  // The service worker stores the catalog after answering; wait for that before going offline.
  await page.waitForFunction(
    async () => (await (await caches.open("content-catalog")).keys()).length > 0,
  );
  await setOffline(context, true);
  await page.goto("/lesson?c=g6-maths-prime-numbers");
  await expect(page.getByText("This lesson isn't saved on this phone yet")).toBeVisible();
  await expect(page.getByRole("link", { name: "Save lessons in Downloads" })).toHaveAttribute(
    "href",
    "/downloads",
  );
  await setOffline(context, false);
});

test("settings show that a guest's progress stays on the phone", async ({ page }) => {
  await onboardGuest(page, { grade: "Class 6" });
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Saved to your account" })).toBeVisible();
  await expect(page.getByText("Progress is kept on this phone only.")).toBeVisible();
});
