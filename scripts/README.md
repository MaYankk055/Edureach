# Scripts

Run these through the `pnpm` commands in `package.json` rather than directly.

| Folder        | Command                                                              | What it does                                                                                        |
| ------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `content/`    | `pnpm content <validate\|build\|status\|approve\|publish\|coverage>` | Content pipeline CLI (`cli.ts`, bundled by `run.mjs`)                                               |
| `curriculum/` | `node scripts/curriculum/build-tree.mjs`                             | Build `curriculum/curriculum.json` and `tree-coverage.md`                                           |
|               | `node scripts/curriculum/progress.mjs`                               | Write `curriculum/progress.json` and print progress                                                 |
| `qa/`         | `BASE_URL=… pnpm smoke`                                              | Read-only post-deploy smoke test (`smoke.mjs`, also run in CI)                                      |
|               | `pnpm lighthouse`                                                    | Lighthouse on throttled mobile, fails below 90                                                      |
|               | `pnpm ai:smoke`                                                      | Live check of the configured AI provider (`ai-smoke.ts`)                                            |
| `tools/`      | —                                                                    | `run-ts.mjs` runs TypeScript scripts that use `@/` imports; `empty.mjs` stands in for `server-only` |
|               | `scripts/tools/render-diagrams.sh`                                   | Re-render the Mermaid diagrams into `docs/architecture/diagrams/`                                   |
