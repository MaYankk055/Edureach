import { spawnSync } from "node:child_process";
import { createSerwistRoute } from "@serwist/turbopack";

// Revision for non-hashed precache entries: the git commit when available.
const revision =
  spawnSync("git", ["rev-parse", "HEAD"], { encoding: "utf-8" }).stdout?.trim() ||
  crypto.randomUUID();

export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute(
  {
    // App-shell routes precached on install so the app opens in airplane mode.
    additionalPrecacheEntries: [
      "/",
      "/login",
      "/onboarding",
      "/profiles",
      "/home",
      "/settings",
      "/tutor",
      "/courses",
      "/courses/subject",
      "/lesson",
      "/practice",
      "/placement",
      "/badges",
      "/downloads",
      "/quiz",
      "/summary",
      "/photo",
      "/homework",
      "/class-board",
      "/family",
      "/privacy",
      "/terms",
      "/~offline",
    ].map((url) => ({ url, revision })),
    swSrc: "src/app/sw.ts",
    // Lesson packs are downloaded per subject from the Downloads screen (Phase 5), not installed
    // for everyone: precaching them would send every subject in every language to every phone.
    globIgnores: ["**/node_modules/**/*", "public/content/**", "public/content-preview/**"],
    useNativeEsbuild: true,
  },
);
