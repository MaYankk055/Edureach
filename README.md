# EduReach AI

A free, AI-powered, offline-first learning PWA for Grades 1–12 in Indian languages, built for shared low-cost Android phones with intermittent internet.

> **Status: Phase 1 complete (foundation).** App shell, three languages, sign-in, onboarding, sibling profiles and the database with security rules. No lessons or AI tools yet. See [the Phase 1 report](docs/reports/phase-1.md).

## Docs

| Doc                                            | Contents                                                                         |
| ---------------------------------------------- | -------------------------------------------------------------------------------- |
| [00 Requirements](docs/00-requirements.md)     | Scope, roles, functional/non-functional requirements, acceptance criteria, risks |
| [01 Architecture](docs/01-architecture.md)     | System diagram, chat and sync sequence diagrams, deployment, repo layout         |
| [02 ER diagram](docs/02-er-diagram.md)         | Data model and RLS conventions                                                   |
| [03 Tech decisions](docs/03-tech-decisions.md) | ADR log (accepted and proposed)                                                  |
| [04 Phase plan](docs/04-phase-plan.md)         | Phases 0–9 with exit criteria                                                    |
| [05 Open questions](docs/05-open-questions.md) | Owner decisions needed                                                           |

## Stack

Next.js 16 (App Router, Turbopack) · TypeScript · Tailwind CSS 4 · shadcn/ui · Serwist (PWA) · Dexie · Zustand · next-intl · Supabase (Postgres, RLS, Auth, Storage, pgvector) · Drizzle · LLM provider adapter (Gemini free tier by default, Claude optional) · Upstash Redis · Vitest · Playwright · Lighthouse CI · GitHub Actions · Vercel · Sentry

## Local setup

Prerequisites: Node 22 (`.nvmrc`), pnpm 10, Docker, Python 3.12 (for the content pipeline).

```bash
pnpm install
cp .env.example .env.local      # AI_PROVIDER=mock by default (no paid calls)
docker compose up -d redis redis-http
pnpm dev                        # http://localhost:3000
```

Without Supabase keys the app runs in guest-only mode (everything on the device).

### Supabase (sign-in and online saving)

Local (Docker):

```bash
pnpm db:start                   # starts Postgres/Auth/Studio; prints the anon key
pnpm db:reset                   # applies migrations + seed
supabase test db                # RLS tests (pgTAP)
```

Put the printed URL and anon key in `.env.local`. Google sign-in also needs `supabase/.env` with
`SUPABASE_AUTH_GOOGLE_CLIENT_ID` and `SUPABASE_AUTH_GOOGLE_SECRET` (free Google Cloud OAuth client).

Cloud project: run `supabase link` then `supabase db push`, enable the Email and Google providers in the
dashboard, and paste `supabase/templates/otp.html` into the Magic Link email template so emails contain
the 6-digit code.

Without Docker, migrations and RLS tests run on any Postgres 16 with pgvector and pgTAP:
`DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres supabase/ci/run-db-tests.sh`

## Scripts

| Command                                                                | Does               |
| ---------------------------------------------------------------------- | ------------------ |
| `pnpm lint` / `pnpm typecheck` / `pnpm test` / `pnpm build`            | Same steps CI runs |
| `pnpm format`                                                          | Prettier           |
| `cd content-pipeline && pip install -r requirements-dev.txt && pytest` | Pipeline tests     |

## Contributing

Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:` …), enforced in CI on pull requests.

## Content and licensing

Only openly licensed or officially free sources, with source URL, licence and attribution stored on every item. See ADR-0009 in [03 Tech decisions](docs/03-tech-decisions.md).
