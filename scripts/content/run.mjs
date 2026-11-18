// Bundles the content CLI (TypeScript, with the app's `@/` imports) and runs it.
// Dependencies stay external; the bundle is cached under node_modules/.cache.
import { build } from "esbuild";
import { pathToFileURL } from "node:url";

const outfile = "node_modules/.cache/edureach/content-cli.mjs";
await build({
  entryPoints: ["scripts/content/cli.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  packages: "external",
  outfile,
  logLevel: "warning",
});
await import(pathToFileURL(outfile).href);
