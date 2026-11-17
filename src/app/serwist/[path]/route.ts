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
      "/privacy",
      "/terms",
      "/~offline",
    ].map((url) => ({ url, revision })),
    swSrc: "src/app/sw.ts",
    useNativeEsbuild: true,
  },
);
