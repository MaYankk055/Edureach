# Supabase

SQL migrations (schema + RLS policies) in `migrations/` are the source of truth. `seed.sql` holds
reference data (grades, boards, badges, feature flags) and is also applied to the cloud project.

## Cloud project (`lkslumhmisunukwcybsf`)

**Status (2026-11-19):** all seven migrations and `seed.sql` are applied (the last two pasted into
the SQL Editor by the owner), content is published with `pnpm content publish` (339 lessons and
2,367 questions, all published), and the owner's account is admin. Security advisor: no table without RLS;
the remaining notices are the intended RPCs callable by signed-in users and the
leaked-password-protection setting (password sign-in isn't used).
The steps below are for re-creating the project.

From your own machine (needs the database password from Dashboard → Project Settings → Database):

    pnpm dlx supabase login
    pnpm dlx supabase link --project-ref lkslumhmisunukwcybsf
    pnpm dlx supabase db push              # applies migrations
    psql "$DB_URL" -f supabase/seed.sql    # or paste seed.sql into the SQL editor
    pnpm content publish                   # lessons, questions, review queue via the API (service key)
    # or: pnpm content build && psql "$DB_URL" -f supabase/content/content.sql

If the first migrations were applied by the connector, mark them as applied before `db push`
(`supabase migration repair --status applied <version>`), as noted in the Phase 1 report.

Then in the dashboard: Authentication → Providers → enable Email (6-digit OTP) and Google;
Authentication → Email Templates → Magic Link: paste `templates/otp.html`;
Authentication → URL Configuration: add `http://localhost:3000/auth/callback` and the production
`/auth/callback` URL.

## Local

    pnpm db:start     # Supabase stack in Docker, prints URL + anon key
    pnpm db:reset     # migrations + seed

Without Docker, migrations and RLS tests run on any Postgres 16 with pgvector and pgTAP:

    DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres pnpm db:test
