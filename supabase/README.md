# Supabase

SQL migrations (schema + RLS policies) in `migrations/` are the source of truth. `seed.sql` holds
reference data (grades, boards, badges, feature flags) and is also applied to the cloud project.

## Cloud project (`lkslumhmisunukwcybsf`)

**Status (2026-11-18):** all three migrations and `seed.sql` are applied (via the Supabase
connector). Security advisor: no table without RLS; the only remaining notices are the five
intended RPCs callable by signed-in users. The steps below are for re-creating the project.

From your own machine (needs the database password from Dashboard → Project Settings → Database):

    pnpm dlx supabase login
    pnpm dlx supabase link --project-ref lkslumhmisunukwcybsf
    pnpm dlx supabase db push              # applies migrations
    psql "$DB_URL" -f supabase/seed.sql    # or paste seed.sql into the SQL editor

Then in the dashboard: Authentication → Providers → enable Email (6-digit OTP) and Google;
Authentication → Email Templates → Magic Link: paste `templates/otp.html`;
Authentication → URL Configuration: add `http://localhost:3000/auth/callback` and the production
`/auth/callback` URL.

## Local

    pnpm db:start     # Supabase stack in Docker, prints URL + anon key
    pnpm db:reset     # migrations + seed

Without Docker, migrations and RLS tests run on any Postgres 16 with pgvector and pgTAP:

    DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres pnpm db:test
