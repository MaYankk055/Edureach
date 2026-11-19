# Deployment and operations

Production runs on **Vercel** (the Next.js app, HTTPS on `*.vercel.app`) and **Supabase**
(project `lkslumhmisunukwcybsf`: Postgres, Auth, region Tokyo `ap-northeast-1`). Both are on free
plans (NFR-6). `vercel.json` runs the server functions in Tokyo (`hnd1`) next to the database;
pages and lesson packs are static and served from Vercel's edge nearest the learner.

## 1. First deployment (owner, about 10 minutes)

1. **Vercel → Add New → Project → Import Git Repository →** `MaYankk055/Edureach`.
   Framework: Next.js (detected). Build command, output and Node version: leave the defaults
   (`pnpm build`; Node from `.nvmrc`). Production branch: `main`.
2. **Environment variables** (Project → Settings → Environment Variables; Production and Preview).
   Copy the values from your `.env.local`:

   | Name                            | Value                                      | Notes                            |
   | ------------------------------- | ------------------------------------------ | -------------------------------- |
   | `NEXT_PUBLIC_SUPABASE_URL`      | `https://lkslumhmisunukwcybsf.supabase.co` | public                           |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | the `sb_publishable_…` key                 | public                           |
   | `SUPABASE_SERVICE_ROLE_KEY`     | the secret key                             | **secret**; server only          |
   | `AI_PROVIDER`                   | `gemini`                                   |                                  |
   | `GEMINI_API_KEY`                | your key                                   | **secret**                       |
   | `AI_DAILY_LIMIT`                | `30`                                       | AI questions per learner per day |

   Leave the rest unset; defaults are in `src/lib/env.ts`. The AI allowance is counted in
   Postgres automatically when the secret key is present.

   **Gemini models.** The free tier is uneven: on 2026-11-19 a new key got 404 for the 2.5 models
   ("no longer available to new users"), 503 "high demand" for `gemini-flash-latest`, and answers
   from the others took anywhere from 1 s to 30 s. The server therefore tries a list of models
   (`GEMINI_TEXT_MODELS` and `GEMINI_VISION_MODELS` in `src/lib/ai/providers/gemini.ts`) and
   hedges: if a model hasn't answered after 3.5 s, or fails, the next one starts, and the first
   good answer wins (28 s limit). To change the list without a code change, set `AI_MODELS_TEXT` /
   `AI_MODELS_VISION` to comma-separated model names. Old `AI_MODEL_TEXT` / `AI_MODEL_VISION` /
   `AI_MODEL_FALLBACK` values are still read and tried after the list.

3. **Deploy.** Note the URL, e.g. `https://edureach-ai.vercel.app`.
4. **Supabase → Authentication → URL Configuration:** Site URL = the Vercel URL; add
   `https://<your-app>.vercel.app/auth/callback` (and `https://*-<team>.vercel.app/auth/callback`
   for previews) to Redirect URLs. **Google provider:** add the same callback in Google Cloud
   Console only if Google sign-in uses your own OAuth client.
5. Open `https://<your-app>.vercel.app/api/health`: it should say `"ok":true,"database":"ok"`.

## 2. Continuous deployment

- Every push to `main` deploys to production; every other branch or pull request gets a preview
  URL. Vercel builds with `pnpm build`, which also builds the lesson packs from `content/`.
- CI (`.github/workflows/ci.yml`) runs lint, typecheck, unit tests, pgTAP RLS tests, the content
  build and E2E on every push. Set **Vercel → Settings → Git → "Wait for checks"** (or a GitHub
  branch protection rule on `main`) so a red CI blocks the production deploy.
- After every successful deployment Vercel tells GitHub, and **`smoke.yml`** runs `pnpm smoke`
  against that URL. To check any URL by hand: `BASE_URL=https://… pnpm smoke`, or GitHub →
  Actions → Smoke test → Run workflow.

## 3. Content updates

Content lives in git (`content/`). After a change: `pnpm content validate`, review, commit and
push (the app's packs rebuild on deploy), then `pnpm content publish` to update the database
(questions for sync, AI retrieval chunks and the review queue).

## 4. Monitoring

| What                                                                                 | Where                                                                                              |
| ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Server logs (JSON: `ai.request`, `ai.crash`, `mastery.recompute`, `health.degraded`) | Vercel → Project → Logs (filter by `event`)                                                        |
| Uptime                                                                               | Point any free monitor (e.g. UptimeRobot) at `/api/health`; 503 means the database isn't answering |
| Database health, slow queries, security advisor                                      | Supabase Dashboard → Advisors / Reports                                                            |
| AI use and cost, feedback, coverage                                                  | `/admin` in the app (admin account)                                                                |

Sentry is not set up (owner decision, 2026-11-19); `.env.example` keeps its variable for later.

## 5. Backups

The free Supabase plan has no point-in-time recovery. **`backup.yml`** dumps the app schemas
(`public`, `private`, schema and data) and the sign-in accounts (`auth.users`,
`auth.identities`) every Sunday 02:00 IST, encrypts them with AES-256, and keeps them 30 days as a
GitHub Actions artifact.

Set up once: GitHub → Settings → Secrets and variables → Actions →

- `SUPABASE_DB_URL`: Supabase → **Connect** → _Session pooler_ URI, with the database password.
- `BACKUP_PASSPHRASE`: a long random passphrase. **Also store it in your password manager**:
  without it the backups can't be opened.

Then Actions → Database backup → **Run workflow** once to check it works.

## 6. Restore drill

Do this once after setting up backups, and then every term. It restores into a **new, empty**
Supabase project, never into production.

1. Download the latest `edureach-db-…` artifact from Actions → Database backup.
2. Decrypt and unpack:
   `gpg --decrypt backup.tgz.gpg > backup.tgz && tar xzf backup.tgz` (asks for the passphrase).
3. Create a scratch Supabase project (free plan allows two). Copy its _Session pooler_ URI as
   `$TARGET`.
4. Restore, in this order (needs `psql` 17: `brew install libpq` on a Mac):

   ```sh
   psql "$TARGET" -v ON_ERROR_STOP=1 -c "create extension if not exists vector schema extensions; create extension if not exists pgcrypto;"
   psql "$TARGET" -v ON_ERROR_STOP=1 -f dump/auth.sql
   psql "$TARGET" -v ON_ERROR_STOP=1 -f dump/app.sql
   ```

5. Check: `select count(*) from public.profiles; select count(*) from public.attempts;` match
   production's numbers on the backup day; Supabase → Advisors shows no table without RLS.
6. Point a local build at the scratch project (`.env.local` URL and keys), run
   `pnpm build && pnpm start -p 3100` and `pnpm smoke`. All checks should pass.
7. Write the date, backup size and time taken in the table below, then delete the scratch project.

| Date                  | Backup | Restore time | Result | By  |
| --------------------- | ------ | ------------ | ------ | --- |
| _first drill pending_ |        |              |        |     |

**Full disaster recovery** (production project lost): do steps 1–5 into a new project, apply
anything newer than the backup from `supabase/migrations/`, update the Vercel environment
variables and the Supabase auth URLs, redeploy, run `pnpm smoke`.

## 7. Rollback

- **App:** Vercel → Deployments → pick the last good one → _Instant Rollback_ (seconds; no rebuild).
- **Database:** migrations only add; to undo one, write a new migration that reverses it.
  Data mistakes: restore the affected tables from the latest backup into a scratch project and
  copy the rows back.
- **Content:** revert the commit in `content/`, push, and run `pnpm content publish`.
