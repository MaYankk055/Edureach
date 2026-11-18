# Phase 5 report: Offline

Date: 2026-11-19

## Exit criteria

| Criterion                           | Status | Evidence                                                                                                                                                                                                                                                                                                       |
| ----------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Playwright airplane-mode E2E passes | Met    | `e2e/offline.spec.ts` (phone and desktop) with the real service worker: download a subject → airplane mode → open a lesson never opened before, take its check, see progress, ask the offline tutor, practise. The test network refuses every request while offline, so everything shown comes from the phone. |
| No duplicate attempts after resync  | Met    | `src/lib/offline/sync.test.ts` runs the sync against the real schema with RLS as the signed-in learner: a lost reply followed by a resend, and two syncs at once, leave exactly one row per attempt.                                                                                                           |

## What was built

| Area             | Details                                                                                                                                                                                                                      |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Downloads screen | `/downloads`: choose class and language, save a subject for offline use with progress, see what's saved, update after new content, remove, storage used and free. Asks the browser for persistent storage. Data-saver aware. |
| Service worker   | Catalog network-first; chapter packs cache-first and never stale (versioned URLs); packs no longer precached (each phone downloads only what it uses); pages with a query string now open offline.                           |
| Background work  | While the app is open and online: keep saved subjects current after a content update, and save progress to the account (on open, when the connection returns, every 2 minutes).                                              |
| Sync queue       | Attempts and XP (batches of 100) sent idempotently; answers to questions the server lacks are deferred, not lost; settings last-write-wins; server mastery recomputed with the shared engine (`POST /api/sync/mastery`).     |
| Settings         | "Saved to your account" card: what's waiting, when it was last saved, Save now.                                                                                                                                              |
| Offline touches  | "Saved for offline" on Courses; a lesson that isn't saved offline links to Downloads; the offline tutor, notes, quiz and photo queue from Phase 4.                                                                           |

## Bugs found and fixed

- Pages with a query string (`/lesson?c=…`, `/courses/subject?key=…`, `/practice?c=…`) showed the "You are offline" page even after a visit: the precache only ignored `utm_*` parameters.
- Every lesson pack in every language was being precached for every learner.
- Playwright routes answer even when the browser is offline, which would have let offline tests pass falsely; the test route now refuses while offline.
- TypeScript error left by an unfinished edit (Downloads route list).
- Disk full on the development Mac (owner freed space); it had also frozen the dev server.

## Test results (local, 2026-11-19)

| Suite                            | Result                                                      |
| -------------------------------- | ----------------------------------------------------------- |
| Unit (Vitest)                    | 146 / 146 pass (7 new sync tests)                           |
| E2E (phone + desktop)            | 52 / 52 pass, 2 layout skips; axe 0 violations on Downloads |
| Lint, typecheck, Prettier, build | Clean                                                       |

## Needs the owner / not done

1. **`content_publish` migration** is still not applied in Supabase (two connector requests were declined). Until it is, the cloud has no lessons, so synced answers are deferred on the phone (kept, sent later) and `/api/sync/mastery` has nothing to compute.
2. **Not tested live:** sync and mastery recompute against the cloud with a signed-in learner.
3. Badges and lesson progress are not yet synced (device only); a sibling's progress on a second phone won't appear.
4. Packs are not compressed beyond HTTP gzip; video and images (FR-OFF-2's 50 MB budget) don't exist yet.
