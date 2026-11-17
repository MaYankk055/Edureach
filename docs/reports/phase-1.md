# Phase 1 report: Foundation

Date: 2026-11-18

## What was built

| Area               | Details                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App shell          | Layout from the approved mockup. Desktop: top bar, sidebar (Learn / Study tools / My progress), usage meter, and on Tutor / Homework / Photo a history column. Phone: Menu drawer (native `<dialog>`) plus a bottom tab bar (Home, Learn, Ask, Badges, Me). Online/offline pill, offline banner, streak and XP pills, language switcher, learner menu (switch learner, settings, sign in/out) |
| Design system      | Professional palette as CSS tokens (`globals.css`) with a high-contrast variant, easy-read font option, text size 100/115/130 %. Components: Button, Field, Choice, PinPad, Avatar, Logo/Wordmark, LanguagePicker, ProfileSelectors, QuickActions, UsageMeter, Sidebar, Drawer, BottomTabs, TopBar                                                                                            |
| Fonts              | Self-hosted Noto Sans (Latin, Devanagari, Gujarati), Baloo 2 / Baloo Bhai 2 headings, Atkinson Hyperlegible; loaded per script via `unicode-range`                                                                                                                                                                                                                                            |
| PWA                | Serwist service worker, 11 app-shell routes precached, offline fallback page, manifest with new icons (any + maskable)                                                                                                                                                                                                                                                                        |
| i18n               | English, Hindi, Gujarati catalogues (184 keys each); Hindi and Gujarati flagged `pending_review`; tests check key parity and ICU placeholders                                                                                                                                                                                                                                                 |
| Sign-in            | Tabs: Google (PKCE), Email 6-digit code, Phone shown as "soon" (flag `auth.phone_otp` off). Optional class code validated on the spot. "Start without an account" guest mode. Language chips read the language name aloud                                                                                                                                                                     |
| Onboarding         | Language → (role, if signed in) → name → picture → class (incl. Foundation Basics) → board → PIN (typed twice, optional) → class code → guardian consent (signed in only)                                                                                                                                                                                                                     |
| Profiles           | "Who is learning?" picker for siblings, PIN gate with 5-try / 30 s lockout, grown-up check to remove a forgotten PIN, saved-to-account vs on-this-phone status                                                                                                                                                                                                                                |
| Home / tools       | Greeting, Class/Board/Language selectors that edit the learner, quick-action cards, "save your progress" prompt for device-only learners. Tool and progress pages are real routes with "being built" states                                                                                                                                                                                   |
| Settings           | Language, text size, letter style, contrast, PIN add/change/remove, account status, policy links                                                                                                                                                                                                                                                                                              |
| Database           | 32 tables with RLS on all, 42 policies, consent-gated learner writes, RPCs for profile+consent, consent revoke, class join, teacher roster. **Applied to your Supabase project** with seed data (13 grades, 3 boards, 3 badges, 3 feature flags)                                                                                                                                              |
| Security hardening | After running the Supabase security advisor: RLS helpers moved to a non-exposed `private` schema, trigger functions not callable via API, pgvector moved to `extensions`. Security headers (nosniff, frame deny, referrer, permissions policy)                                                                                                                                                |
| CI                 | Added a database job (migrations + pgTAP on Postgres 16) and a desktop E2E project                                                                                                                                                                                                                                                                                                            |

## Test results (local, 2026-11-18)

| Suite                                              | Result                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit (Vitest)                                      | 33 / 33 pass: uuidv7, PIN hashing and lockout, local profiles, join codes, onboarding step order, i18n parity and placeholders, env validation                                                                                                                                                                                                                                                                                                |
| Database (pgTAP, Postgres 16)                      | 38 / 38 pass: RLS on every table, helpers not in `public`, owner isolation, consent gating, teacher access only via class, no self-promotion, no client mastery or audit-log writes, flags read-only for non-admins, AI/MT content can't be inserted as published                                                                                                                                                                             |
| E2E (Playwright, phone Pixel 5 + desktop 1440×900) | 20 / 20 pass (2 layout-specific skips): Hindi and Gujarati onboarding, reload persistence, class-code validation, PIN switching with a single counted failure, language switch from Home, high contrast, drawer navigation, desktop sidebar + history column, **airplane-mode reopen** of Home and Settings, axe WCAG 2.1 AA with 0 violations on sign-in, onboarding, Home, Tutor, Settings and Profiles. Run with and without Supabase keys |
| Lighthouse (`/login`, default mobile throttling)   | Performance 96, Accessibility 100, Best practices 100, SEO 100; LCP 0.8 s, TBT 240 ms, 629 KiB transferred                                                                                                                                                                                                                                                                                                                                    |
| Supabase security advisor                          | No table without RLS; 5 remaining warnings are the intended RPCs (each checks ownership)                                                                                                                                                                                                                                                                                                                                                      |

Bugs found and fixed by the tests: quick-card hint text failed colour contrast at 90 % opacity; the desktop logo link's accessible name didn't match its visible text; the class-code field disappeared when Supabase wasn't configured.

## What is mocked or placeholder

- Streak and XP show 0; usage meter shows 0 / 30 (real values in Phases 3 and 4).
- Courses, Ask Tutor, Homework, Quiz, Photo, Chapter Notes, Downloads, Badges and Class Board show "being built".
- Placement test is not in onboarding yet (Phase 3, needs the question bank).
- Teachers get the `teacher` role and a learner profile to explore; class tools come in Phase 6.

## What is missing / known limitations

- **Sign-in not tested end to end against the live project.** This workspace's network blocks `*.supabase.co`, so I applied the schema through the Supabase connector but could not click through Google or email sign-in. You need to finish the dashboard setup (below) and try it once from your machine.
- **Supabase dashboard steps (owner confirmed done 2026-11-18):** Authentication → Providers: enable Email and Google (Google needs a free OAuth client from Google Cloud Console); Email Templates → Magic Link: paste `supabase/templates/otp.html` so emails contain the 6-digit code; URL Configuration: add `http://localhost:3000/auth/callback` (and the Vercel URL in Phase 8).
- Migrations were applied by the connector, so the cloud project's migration history uses connector timestamps rather than the file names. If you later run `supabase db push`, mark the three files as applied first with `supabase migration repair`.
- Hindi and Gujarati UI text is AI-written and needs a native-speaker review.
- Consent is account-holder self-declaration (ADR-0014 describes the gap).
- Speech for language names depends on the phone having Hindi/Gujarati voices.
- Audit exception: `picomatch` ReDoS advisory (GHSA-fc5q-39xc-vjpf, no fix released) now also arrives through next-intl's build-time file watcher. It is ignored in `pnpm-workspace.yaml` with the reason written next to it; it never ships to browsers. Remove the exception when a fix is out.
- Data export / account deletion and the Content-Security-Policy header are Phase 6–7.
- Pushed to `MaYankk055/Edureach` on 2026-11-18. The secret key was rotated by the owner; the new one is only in the git-ignored `.env.local`.

## How to test

```bash
pnpm install
pnpm test
DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres pnpm db:test
pnpm build && pnpm exec playwright install chromium && pnpm test:e2e
```

Manual: `pnpm build && pnpm start`, open http://localhost:3000 on a phone or in Chrome device mode, start without an account, pick हिन्दी, finish onboarding, then DevTools → Network → Offline and reload.

Screenshots: `docs/reports/phase-1/`.
