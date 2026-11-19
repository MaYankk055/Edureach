// Runs a TypeScript script that uses the app's `@/` imports: bundles it with esbuild, then runs it.
import { build } from "esbuild";
import { basename } from "node:path";
import { pathToFileURL } from "node:url";

const entry = process.argv[2];
const outfile = `node_modules/.cache/edureach/${basename(entry, ".ts")}.mjs`;
await build({
  entryPoints: [entry],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  packages: "external",
  outfile,
  logLevel: "warning",
  alias: { "server-only": "./scripts/tools/empty.mjs" },
});
process.argv.splice(2, 1);
await import(pathToFileURL(outfile).href);
