# Phase 1 report: Foundation

Date: 2026-11-17

## What was built
| Area | Details |
|---|---|
| PWA shell | Serwist service worker (`@serwist/turbopack`), precached app shell, offline fallback page, web manifest, maskable icons, all routes statically prerendered |
| Design system | "Exercise notebook" tokens (ruled page, ink blue, kraft cover, margin red), name-label component, hand-written shadcn-style primitives (Button, Field, PinPad, Avatar), 48 px minimum touch targets, high-contrast mode, easy-read font, text size 100/115/130 % |
| Fonts | Self-hosted Noto Sans (Latin, Devanagari, Gujarati) and Atkinson Hyperlegible, 2 weights each; no third-party font requests |
| i18n | English, Hindi, Gujarati catalogues (Hindi and Gujarati marked `pending_review`); key-parity and placeholder tests; language picker with spoken language names (Web Speech API) |
| Database | 29 tables, helpers and RLS policies in `supabase/migrations`; seed for grades, boards, badges, feature flags; Supabase `config.toml` with email OTP template and Google provider |
| Auth | Google (PKCE), Email 6-digit OTP, guest mode; Phone tab shown as unavailable (flag `auth.phone_otp` off) |
| Onboarding | Who (student/teacher) → name → picture → class → board → PIN → class code → guardian consent (signed in only) |
| Profiles | Multiple learners per phone, notebook-cover switcher, PIN with lockout and grown-up reset, per-profile language and reading settings |
| Consent | Guest profiles stay on the device; `create_profile_with_consent()` saves profile and consent atomically; class codes entered offline are joined after consent |
| Policies | Draft Privacy Policy and Terms (English) |
| CI | New jobs: database (migrations + pgTAP RLS tests) and E2E (Playwright + axe) |

## Test results (local run)
| Suite | Result |
|---|---|
| Unit (Vitest) | 27 / 27 pass: uuidv7, PIN hashing and lockout, local profiles, join codes, i18n parity |
| Database (pgTAP) | 31 / 31 pass: RLS on every table, owner isolation, consent gating, teacher access via class only, no self-promotion, no client mastery writes, AI/MT content can't be inserted as published |
| E2E (Playwright, Pixel 5 profile) | 5 / 5 pass: Hindi and Gujarati onboarding, PIN switching, airplane-mode reopen, axe WCAG 2.1 AA scan (0 violations on welcome, home, settings) |
| Lighthouse (`/welcome`, default mobile throttling) | Performance 90, Accessibility 100, Best practices 100, SEO 100; LCP 2.4 s, TBT 350 ms, 545 KiB total transfer |

A real bug found by E2E and fixed: one wrong PIN was counted twice because the check ran in a React effect that re-fired on re-render.

## What is mocked or placeholder
- Streak and XP show 0 (real values come from Phase 3).
- All menu tools and Courses/Downloads/Leaderboard/Badges are real routes showing "coming soon".
- Placement test is not in onboarding yet (Phase 3, needs the question bank from Phase 2).
- Teacher accounts get the teacher role but no class tools yet (Phase 6).

## What is missing / known limitations
- **Not tested against a live Supabase project.** Migrations and RLS are tested on Postgres 16 with a stub of Supabase's `auth` schema. Google and email sign-in need a Supabase project and keys (Phase 8, or earlier if you create the project now).
- Hindi and Gujarati UI text was written by an AI and needs a native-speaker review.
- Parental consent is account-holder self-declaration (see ADR-0014 for the gap and the fix).
- Text-to-speech depends on the phone having Hindi/Gujarati voices; without them the speaker button does nothing.
- Data export and account deletion are listed in the Privacy Policy but not built yet (Phase 6 admin tools / Phase 7).
- Content-Security-Policy header not set yet (Phase 7).
- Lighthouse only measured on `/welcome`; other screens need a seeded profile (Phase 7 Lighthouse CI).

## How to test
```bash
pnpm install
pnpm test                       # unit
pnpm build && pnpm exec playwright test   # E2E (installs: pnpm exec playwright install chromium)
DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres supabase/ci/run-db-tests.sh
```
Manual: `pnpm build && pnpm start`, open on a phone or Chrome device mode, onboard as a guest, then DevTools → Network → Offline and reload.
