# EduReach AI

A free, AI-powered, offline-first learning PWA for Grades 1–12 in Indian languages, built for shared low-cost Android phones with intermittent internet.

> **Status: Phase 0 complete (planning, restarted 2026-11-18).** Docs, diagrams, design system, repo tooling and CI are in place; the app is a branded placeholder page. See the [Phase 0 report](docs/reports/phase-0.md). The first build (notebook theme, Phases 0–1) is archived at tag `archive/2026-11-17-notebook`.

## Docs

| Doc                                            | Contents                                                                         |
| ---------------------------------------------- | -------------------------------------------------------------------------------- |
| [00 Requirements](docs/00-requirements.md)     | Scope, roles, functional/non-functional requirements, acceptance criteria, risks |
| [01 Architecture](docs/01-architecture.md)     | System diagram, chat and sync sequence diagrams, deployment, repo layout         |
| [02 ER diagram](docs/02-er-diagram.md)         | Data model and RLS conventions                                                   |
| [03 Tech decisions](docs/03-tech-decisions.md) | ADR log                                                                          |
| [04 Phase plan](docs/04-phase-plan.md)         | Phases 0–9 with exit criteria                                                    |
| [05 Open questions](docs/05-open-questions.md) | Owner decisions                                                                  |
| [06 Design system](docs/06-design-system.md)   | Brand, colour and type tokens, layout, components; mockups in `docs/design/`     |

## Stack

Next.js 16 (App Router, Turbopack) · TypeScript · Tailwind CSS 4 · shadcn/ui · Serwist (PWA) · Dexie · Zustand · next-intl · Supabase (Postgres, RLS, Auth, Storage, pgvector) · Drizzle · LLM provider adapter (Gemini free tier by default, Claude optional) · Upstash Redis · Vitest · Playwright · Lighthouse CI · GitHub Actions · Vercel · Sentry

Phase 0 installs only what the placeholder and CI need; the rest arrives with the phase that uses it.

## Local setup

Prerequisites: Node 22 (`.nvmrc`), pnpm 10, Docker (optional, for Redis/Postgres), Chrome or `pnpm exec playwright install chromium` for E2E.

```bash
pnpm install
cp .env.example .env.local      # nothing to fill in yet: AI_PROVIDER=mock, guest-only
pnpm dev                        # http://localhost:3000
docker compose up -d            # optional: Redis (+ Upstash REST shim) and Postgres with pgvector
```

## Scripts

| Command                             | Does                                   |
| ----------------------------------- | -------------------------------------- |
| `pnpm lint` / `pnpm typecheck`      | ESLint, TypeScript (strict)            |
| `pnpm test`                         | Vitest unit tests                      |
| `pnpm build && pnpm test:e2e`       | Production build, Playwright + axe     |
| `pnpm format` / `pnpm format:check` | Prettier (with Tailwind class sorting) |
| `scripts/render-diagrams.sh`        | Re-render Mermaid diagrams in `docs/`  |

CI (`.github/workflows/ci.yml`) runs format check, lint, typecheck, unit tests with coverage, build, production dependency audit, E2E with axe, and commitlint on pull requests.

## Contributing

Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:` …), enforced in CI on pull requests.

## Content and licensing

Only openly licensed or officially free sources, with source URL, licence and attribution stored on every item. See ADR-0009 in [03 Tech decisions](docs/03-tech-decisions.md). Fonts are SIL OFL; icons are Lucide (ISC). The EduReach name, mark and palette are original.
