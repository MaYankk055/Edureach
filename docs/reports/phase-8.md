# Phase 8 report: Deployment

Date: 2026-11-19

## Exit criteria

| Criterion                | Status                    | Evidence                                                                                                                                                                                                                      |
| ------------------------ | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Live URL                 | **Waiting for the owner** | The code is on GitHub (`feat/phases-2-8`). Importing the repo in Vercel and adding six environment variables is a dashboard step: [deployment.md §1](../operations/deployment.md#1-first-deployment-owner-about-10-minutes).  |
| Smoke tests green        | Ready; green locally      | `pnpm smoke` (11 checks: pages, security headers, PWA files, published catalog, database health, AI auth and size limits) passes against the production build on this Mac. `smoke.yml` runs it after every Vercel deployment. |
| Restore drill documented | Met                       | [deployment.md §6](../operations/deployment.md#6-restore-drill): decrypt, restore into a scratch project, verify counts and RLS, run the smoke test, record the result. The first drill is due once backups are set up.       |

## What was built

| Area               | Details                                                                                                                                                                                  |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Production backend | The Supabase project (Tokyo) is production: all migrations and seed applied, content published, owner is admin.                                                                          |
| Hosting config     | `vercel.json`: server functions in Tokyo (`hnd1`), next to the database; static pages and lesson packs from Vercel's edge. HTTPS and HSTS on `*.vercel.app`.                             |
| Environment        | Six variables to set (table in deployment.md); everything else has safe defaults in `src/lib/env.ts`.                                                                                    |
| CD                 | Vercel Git integration: `main` → production, other branches → preview URLs. CI must pass before production (Vercel "wait for checks" or branch protection).                              |
| Health             | `GET /api/health`: server configured, database reachable (503 otherwise), commit and region. For uptime monitors.                                                                        |
| Logs               | One JSON line per event (`ai.request` with tool, status and timing; `ai.crash`; `mastery.recompute`; `health.degraded`), never message text or personal data. Readable in Vercel → Logs. |
| Smoke tests        | `scripts/qa/smoke.mjs` / `pnpm smoke`; `.github/workflows/smoke.yml` on every successful deployment, or by hand for any URL.                                                             |
| Backups            | `.github/workflows/backup.yml`: weekly `pg_dump` 17 of the app schemas and sign-in accounts, AES-256 encrypted with the owner's passphrase, kept 30 days.                                |
| Docs               | [deployment.md](../operations/deployment.md): first deployment, CD, content updates, monitoring, backups, restore drill, disaster recovery, rollback.                                    |

Sentry is not used (owner decision, 2026-11-19): JSON logs and the health endpoint instead.

## Also in this phase

- **Rest-day grace for streaks** (FR-GAME), found missing while writing the guides: one day off
  between active days no longer breaks a streak; two days do. Engine and parity tests updated.
- The work of phases 2–8 is committed in one commit on `feat/phases-2-8` and pushed (owner's
  decision to commit once). An empty stray file named `....` in the project folder was left out of
  the commit and not deleted.

## Needs the owner

1. **Vercel:** import the repo, add the environment variables, deploy (deployment.md §1). Merge
   `feat/phases-2-8` into `main` for production (a pull request link was printed by `git push`:
   `https://github.com/MaYankk055/Edureach/pull/new/feat/phases-2-8`).
2. **Supabase auth URLs:** Site URL and the `/auth/callback` redirect for the Vercel domain.
3. **GitHub secrets** `SUPABASE_DB_URL` and `BACKUP_PASSPHRASE`, run the backup once, then the
   restore drill.
4. Check that CI is green on GitHub (Actions tab). CI could not be watched from here (private
   repository, no GitHub CLI).
