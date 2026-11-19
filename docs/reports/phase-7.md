# Phase 7 report: Quality

Date: 2026-11-19

## Exit criteria

| Criterion                                             | Status               | Evidence                                                                                                                                                                                                  |
| ----------------------------------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lighthouse ≥ 90 across categories on throttled mobile | Met                  | `pnpm lighthouse` (default mobile profile: slow 4G, 4× CPU slowdown, devtools throttling) on 11 screens, guest and learner. Every category scores 99–100 (table below).                                   |
| OWASP checklist complete                              | Met (A09 in Phase 8) | [docs/operations/security.md](../operations/security.md): Top 10 with controls and the test that guards each one. Logging/monitoring (A09) is Sentry and structured logs, which the plan puts in Phase 8. |

### Lighthouse (2026-11-19, production build, `pnpm lighthouse`)

| Screen                   | Perf. | A11y | Best pr. | SEO | LCP   |
| ------------------------ | ----- | ---- | -------- | --- | ----- |
| `/` (start, first visit) | 99    | 100  | 100      | 100 | 1.7 s |
| `/login`                 | 99    | 100  | 100      | 100 | 1.6 s |
| `/onboarding`            | 99    | 100  | 100      | 100 | 1.6 s |
| `/privacy`               | 100   | 100  | 100      | 100 | 1.5 s |
| `/teach`                 | 100   | 100  | 100      | 100 | 1.5 s |
| `/home` (learner)        | 100   | 100  | 100      | 100 | 1.2 s |
| `/courses`               | 100   | 100  | 100      | 100 | 1.2 s |
| `/practice`              | 100   | 100  | 100      | 100 | 1.3 s |
| `/badges`                | 100   | 100  | 100      | 100 | 1.4 s |
| `/downloads`             | 99    | 100  | 100      | 100 | 1.5 s |
| `/settings`              | 100   | 100  | 100      | 100 | 1.2 s |

**About the method.** Lighthouse's default "simulated" mode estimates load times from a request
graph instead of slowing the page down. On this development Mac its CPU benchmark swung between
~1,750 and ~3,200 between runs (other apps running), and its estimates moved by up to ±10 points
for unchanged pages. We use devtools throttling, which really slows the network and CPU to the
same mobile profile and measures. In simulated mode, the guest pages scored 84–93 after the
changes below (71–97 before).

## Performance work

| Change                                                                                                                                           | Effect                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------- |
| Hindi and Gujarati fonts no longer download on English pages (the language picker draws other scripts with the phone's font)                     | −250 KB on the first visit               |
| Hindi and Gujarati text bundles load on demand (precached for offline)                                                                           | −25 KB of JavaScript on every page       |
| Sign-in validates e-mail and code with plain checks instead of Zod                                                                               | −30 KB of JavaScript on the first screen |
| Onboarding's first step is in the prerendered HTML (no longer waits for scripts and auth)                                                        | first paint 3.5 s → 1.7 s                |
| `/` shows sign-in directly for a first visit instead of redirecting; a returning learner is sent to Home by a tiny script before anything paints | start page 84 → 99                       |
| "Start" link on Home renamed "Find my level"                                                                                                     | SEO link-text audit                      |

## Security work

- **Content-Security-Policy** (connect only to this site and the Supabase project; no frames, plugins, third-party scripts or foreign form targets), **HSTS** and **COOP** headers. See the note on `'unsafe-inline'` in the security review.
- **Request size caps** on both API routes, counted while streaming: 413 before any parsing.
- **Rate limit** on the mastery recompute endpoint.
- Bundle scan: no secret keys in the browser code. `pnpm audit --prod`: no known vulnerabilities.

## Tests added

| Test                        | What it checks                                                               |
| --------------------------- | ---------------------------------------------------------------------------- |
| `e2e/security.spec.ts`      | Security headers; no CSP violation on 14 screens; oversized requests refused |
| `e2e/a11y.spec.ts`          | axe (WCAG 2.1 AA) now on 18 screens in Hindi (was 5)                         |
| `e2e/onboarding.spec.ts`    | Start page: sign-in for a first visit, Home for a returning learner          |
| `src/lib/http.test.ts`      | Capped body reader (declared size, streamed size, bad JSON)                  |
| `scripts/qa/lighthouse.mjs` | Repeatable Lighthouse run with a ≥ 90 gate                                   |

## Test results (local, 2026-11-19)

| Suite                                                 | Result                            |
| ----------------------------------------------------- | --------------------------------- |
| Unit + DB (Vitest)                                    | 180 / 180                         |
| E2E (phone + desktop)                                 | 66 / 66 passed, 2 layout skips    |
| Lighthouse                                            | all categories ≥ 99 on 11 screens |
| Lint, typecheck, Prettier, build, `pnpm audit --prod` | Clean                             |

## Content spot-checks

`pnpm content validate`: 6 sources, 57 subjects, 16 chapters, 32 concepts, every item with a
source and licence. Published to the cloud: 96 lessons and 480 questions, of which the 6 lessons
(and 30 questions) you approved are live; **90 lessons wait for review**. Now that your account is
admin, you can review them in the app at `/review` (or with `pnpm content approve`).

## Needs the owner / not done

1. Review the remaining 90 lessons (`/review`), and have Hindi and Gujarati checked by a native speaker.
2. Optional: Supabase Dashboard → Authentication → enable leaked-password protection (not used by EduReach's sign-in, but it clears the advisor notice).
3. Not tested on a real low-end Android phone and on Firefox/Safari (NFR-3); planned for the pilot.
