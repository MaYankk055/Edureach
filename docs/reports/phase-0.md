# Phase 0 report: Planning (restart)

Date: 2026-11-18

The project was restarted from scratch at the owner's request, with a new brand and a layout modelled on the reference screenshots. The first build (Phases 0–1, "notebook" theme) is preserved at tag `archive/2026-11-17-notebook` and branch `archive/notebook-v1`. Nothing from its code was carried over; its documented decisions were re-reviewed and reused where still valid.

## What was built

| Area          | Details                                                                                                                                                                                                                                                                                                             |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Requirements  | `docs/00-requirements.md`: roles, FR-AUTH … FR-SAFE with IDs, NFRs with how each is verified, MVP acceptance criteria, risks. Shell requirements rewritten for the reference-style layout (sidebar + history column on desktop; drawer + bottom tabs on phones)                                                     |
| Architecture  | `docs/01-architecture.md` + rendered `docs/diagrams/system-architecture.{svg,png}`, Chat Tutor and offline-sync sequence diagrams, deployment table, repo layout, security boundaries                                                                                                                               |
| Data model    | `docs/02-er-diagram.md` + `docs/diagrams/er-diagram.{svg,png}`: all 27 tables from the brief's minimum list plus consents, content_chunks, content_packs, feature_flags, audit_log; RLS conventions                                                                                                                 |
| Decisions     | `docs/03-tech-decisions.md`: ADR-0001 … 0014 carried over, ADR-0015 (brand and layout) proposed                                                                                                                                                                                                                     |
| Design system | `docs/06-design-system.md`: original mark, palette with measured WCAG contrast, Baloo 2 / Noto Sans type scale, layout grid, component list. Mockups: brand board, desktop sign-in, desktop app shell, Hindi offline phone home (`docs/design/*.png`, source `docs/design/mockup.html`)                             |
| Plan          | `docs/04-phase-plan.md` (exit criteria per phase), `docs/05-open-questions.md`                                                                                                                                                                                                                                      |
| Repo          | Fresh Next.js 16.4.6 + React 19.3 + TypeScript strict + Tailwind 4.3.5, brand tokens in `globals.css`, self-hosted OFL fonts, Zod-validated server env module, placeholder page, `.env.example`, `docker-compose.yml` (Redis + Upstash REST shim, Postgres 16 + pgvector), Prettier, ESLint, commitlint, Dependabot |
| CI            | GitHub Actions: format, lint, typecheck, unit tests with coverage, build, production dependency audit, Playwright E2E with axe, commitlint on PRs                                                                                                                                                                   |

## Test results (local run, 2026-11-18)

| Check                                  | Result                                                                                                    |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Prettier, ESLint, `tsc --noEmit`       | Pass, 0 warnings                                                                                          |
| Unit (Vitest)                          | 6 / 6 pass (env validation: defaults, empty strings, coercion, bad provider, missing key, negative limit) |
| Build                                  | Pass; both routes static                                                                                  |
| E2E (Playwright, Pixel 5 profile)      | 2 / 2 pass: brand renders; axe WCAG 2.1 AA scan with 0 violations                                         |
| `pnpm audit --prod --audit-level high` | 0 vulnerabilities                                                                                         |
| CI on GitHub                           | **Not run yet** — see "What is missing"                                                                   |

## What is mocked or placeholder

- The app is a single branded placeholder page. Everything in the mockups is static HTML, not React.
- `AI_PROVIDER=mock` is the only provider that exists (as an env value; the adapter is Phase 4).

## What is missing / known limitations

- **Not pushed to GitHub yet.** The session's GitHub credentials stopped working after the initial clone (`repository not found` on push/ls-remote, `GH_TOKEN` invalid), so the restart commit and the archive tag/branch exist only in this workspace. Reconnecting GitHub for Claude (claude.ai → Settings → Connectors) and asking me to push will publish them; CI then runs on the push.
- Dev-only advisory: `picomatch` (via ESLint plugins) has a high-severity ReDoS advisory with no patched version. It never ships to users; CI audits production dependencies only and Dependabot watches the rest.
- Free-tier limits (Gemini, Supabase, Vercel, Upstash) are as of the first build's check; re-verified in Phase 8.
- Brand and layout (ADR-0015) need your approval before Phase 1 builds them.

## How to test

```bash
pnpm install
pnpm lint && pnpm typecheck && pnpm test
pnpm build && pnpm exec playwright install chromium && pnpm test:e2e
```

Open `docs/design/mockup.html` in a browser from the repo root (after `pnpm install`, so fonts load), or view the PNGs in `docs/design/`.

## Next: Phase 1 (Foundation)

PWA shell in the approved layout, design-system components, en/hi/gu i18n, Supabase schema + RLS with pgTAP tests, sign-in (Google, Email OTP, guest; Phone tab flagged "soon"), onboarding with consent, sibling profiles with PIN.
