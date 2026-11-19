# EduReach AI

A free, AI-powered, offline-first learning PWA for Grades 1–12 in Indian languages, built for shared low-cost Android phones with intermittent internet.

> **Status: all phases built (0–9) and deployed to [edureach.vercel.app](https://edureach.vercel.app).** Content pipeline, learning engine, AI tools with guardrails, offline mode, teacher/parent/admin roles, quality (Lighthouse 99–100, CSP, [OWASP review](docs/operations/security.md)), deployment tooling ([guide](docs/operations/deployment.md)) and evaluation docs ([pilot plan](docs/evaluation/pilot-plan.md)). **339 lessons and 2,367 questions are published across Classes 1–12 (89 chapters of a 634-chapter tree). All are AI-written and AI-reviewed under the owner's delegation; a human spot-check is advised.** Guides: [learners and parents](docs/guides/learner-and-parent.md) · [teachers](docs/guides/teacher.md) · [admins and reviewers](docs/guides/admin-and-reviewer.md) · [API](docs/architecture/api.md) · [limitations and roadmap](docs/project/limitations-and-roadmap.md). Reports: [0](docs/reports/phase-0.md) · [1](docs/reports/phase-1.md) · [2](docs/reports/phase-2.md) · [3](docs/reports/phase-3.md) · [4](docs/reports/phase-4.md) · [5](docs/reports/phase-5.md) · [6](docs/reports/phase-6.md) · [7](docs/reports/phase-7.md) · [8](docs/reports/phase-8.md) · [9](docs/reports/phase-9.md).

## Project structure

```
src/           app code: app/ (screens + API), components/, lib/ (ai, content, engine, offline …), messages/, stores/
content/       lesson chapters (JSON), sources and licences   → content/README.md
curriculum/    planned chapter tree for Classes 1–12           → curriculum/README.md
supabase/      database migrations, RLS and tests              → supabase/README.md
scripts/       content pipeline, curriculum, QA and tools      → scripts/README.md
e2e/           Playwright browser tests
docs/          all documentation                               → docs/README.md
public/        icons and brand (built lesson packs are git-ignored)
```

## Docs

| Doc                                                   | Contents                                                             |
| ----------------------------------------------------- | -------------------------------------------------------------------- |
| [Docs index](docs/README.md)                          | Every document, grouped by topic                                     |
| [Requirements](docs/project/requirements.md)          | Scope, roles, requirements, acceptance criteria, risks               |
| [Architecture](docs/architecture/overview.md)         | System and sequence diagrams, deployment, repository layout          |
| [Data model](docs/architecture/er-diagram.md)         | ER diagram and RLS conventions                                       |
| [Tech decisions](docs/architecture/tech-decisions.md) | ADR log                                                              |
| [Design system](docs/design/design-system.md)         | Brand, colour and type tokens, layout, components                    |
| [Deployment](docs/operations/deployment.md)           | Hosting, CD, backups, restore drill, rollback                        |
| [Coverage](docs/content/coverage.md)                  | Content per class, subject and language, generated from the database |
| [Content guide](content/README.md)                    | Chapter file format, licensing rules, review workflow                |

## Stack

Next.js 16 (App Router, Turbopack) · TypeScript · Tailwind CSS 4 · shadcn/ui · Serwist (PWA) · Dexie · Zustand · next-intl · Supabase (Postgres, RLS, Auth, Storage, pgvector) · Drizzle · LLM provider adapter (Gemini free tier by default, Claude optional) · Upstash Redis · Vitest · Playwright · Lighthouse CI · GitHub Actions · Vercel · Sentry

Dependencies arrive with the phase that uses them (no Drizzle, Upstash or Sentry yet).

## Local setup

Prerequisites: Node 22 (`.nvmrc`), pnpm 10, Docker (optional, for Redis/Postgres), Chrome or `pnpm exec playwright install chromium` for E2E.

```bash
pnpm install
cp .env.example .env.local      # add NEXT_PUBLIC_SUPABASE_URL + publishable key for sign-in
pnpm dev                        # http://localhost:3000 (service worker is off in dev)
pnpm build && pnpm start        # production build: PWA + offline
docker compose up -d            # optional: Redis (+ Upstash REST shim) and Postgres with pgvector
```

Without Supabase keys the app runs guest-only (everything stays on the device). Database setup
and the Supabase dashboard steps for Google and email sign-in are in [supabase/README.md](supabase/README.md).

## Scripts

| Command                             | Does                                   |
| ----------------------------------- | -------------------------------------- |
| `pnpm lint` / `pnpm typecheck`      | ESLint, TypeScript (strict)            |
| `pnpm test`                         | Vitest unit tests                      |
| `pnpm build && pnpm test:e2e`       | Production build, Playwright + axe     |
| `pnpm format` / `pnpm format:check` | Prettier (with Tailwind class sorting) |
| `scripts/tools/render-diagrams.sh`  | Re-render the architecture diagrams    |
| `pnpm content validate`             | Check every content file               |
| `pnpm content build [--preview]`    | Build lesson packs and the content SQL |
| `pnpm content approve <target>`     | Record a review decision               |
| `pnpm content publish`              | Upsert content into Supabase (API)     |
| `pnpm content coverage`             | Regenerate `docs/content/coverage.md`  |
| `pnpm lighthouse`                   | Lighthouse on throttled mobile (≥ 90)  |
| `BASE_URL=… pnpm smoke`             | Post-deploy smoke test                 |
| `pnpm ai:smoke`                     | Live check of the AI provider          |

CI (`.github/workflows/ci.yml`) runs format check, lint, typecheck, unit tests with coverage, build, production dependency audit, E2E with axe (phone + desktop, incl. offline), migrations + RLS tests on Postgres 16, and commitlint on pull requests.

## Contributing

Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:` …), enforced in CI on pull requests.

## Content and licensing

Only openly licensed or officially free sources, with source URL, licence and attribution stored on every item. See ADR-0009 in [Tech decisions](docs/architecture/tech-decisions.md). Fonts are SIL OFL; icons are Lucide (ISC). The EduReach name, mark and palette are original.
