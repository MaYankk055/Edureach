# Phase 2 report: Content

Date: 2026-11-18

## Exit criteria

| Criterion                                    | Status | Evidence                                                                                                                                                                                                                        |
| -------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Every seeded item has a source and a licence | Met    | Enforced four times: Zod schema, `pnpm content validate`, a non-null foreign key in Postgres, and a database test. [docs/content/coverage.md](../content/coverage.md) reports **0** items without licence and attribution.      |
| Coverage table generated from the DB         | Met    | `pnpm content coverage` loads the real migrations, seed and generated SQL into Postgres (PGlite) and queries `public.content_coverage()` as the anonymous role, then writes [docs/content/coverage.md](../content/coverage.md). |

## What was built

| Area           | Details                                                                                                                                                                                                                                                                                |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Content schema | `src/lib/content/schemas.ts` (Zod): chapter files, lessons (objectives, text, worked examples, activities, tips, diagrams, key words), MCQ and fill-in questions, sources, review records. The app and the pipeline share it.                                                          |
| Pipeline       | `pnpm content validate · build [--preview] · status · approve · reject · pull-reviews · coverage` (`scripts/content/cli.ts`). Deterministic UUIDv5 ids, idempotent SQL, prerequisite-cycle check, review hashes. ADR-0016 records why it is TypeScript and how review works.           |
| Seed slice     | 16 chapters (Class 1–5 Maths and EVS, Class 6–8 Maths and Science), 32 concepts, 96 lessons and 480 questions in English, Hindi and Gujarati. Full Class 1–12 subject tree (57 subjects). Six reference sources (NCERT textbooks and NCF-FS 2022), all link-out only.                  |
| Lesson player  | `/courses` (class picker, subjects), `/courses/subject` (chapters, concepts, progress), `/lesson` (lesson, read-aloud per block, diagrams, 3-question check with two tries and hints, result, practice). Falls back to another published language and says so.                         |
| Question bank  | 5 questions per concept per language: 3 lesson-check, 2 practice. Typed answers accept Hindi and Gujarati digits, the Unicode minus, any case and punctuation. Every answer is stored on the device as an append-only attempt with a UUIDv7 (synced in Phase 5).                       |
| Diagrams       | Four kinds drawn from data as SVG (groups of objects, fraction bars, number lines with jumps, grids): a few bytes each, crisp, offline, with required alt text.                                                                                                                        |
| Review queue   | `/review`: reviewers approve or reject a lesson with its questions (`review_decide()` RPC, audit-logged); without a reviewer account, a local preview of unreviewed packs. Decisions in the files via `pnpm content approve/reject`; in-app decisions copied back with `pull-reviews`. |
| Database       | Migration `20261119000000_content_review.sql`: `origin` on lessons and summaries (so the existing publish guard also covers AI-written lessons), `review_decide()`, `content_coverage()`. pgTAP test `content_review.test.sql`.                                                        |
| Offline        | Content packs are same-origin static JSON. The service worker caches them network-first (`content` cache, 90 days); `/courses/subject` and `/lesson` are precached.                                                                                                                    |
| CI             | `pnpm build` now validates and builds content first, so invalid content fails the build. The database job builds the content SQL and loads it twice into Postgres 16 after the pgTAP tests.                                                                                            |

## Content in numbers

| Item                    | Count | Status                              |
| ----------------------- | ----- | ----------------------------------- |
| Chapters                | 16    | One per subject in the slice        |
| Concepts                | 32    | Two per chapter, with prerequisites |
| Lessons (3 languages)   | 96    | All waiting for review              |
| Questions (3 languages) | 480   | All waiting for review              |
| Items without licence   | 0     |                                     |

## Test results (local, 2026-11-18)

| Suite                                        | Result                                                                                                                                                                                                                                                                                                                       |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit (Vitest)                                | 77 / 77 pass. New: answer matching, catalog helpers, device progress, pipeline (RFC 4122 v5 test vector, validation errors, review hashes, packs, SQL) and 11 database tests on PGlite (RLS visibility, publish guard, idempotent re-runs, `review_decide()`, coverage). Pipeline line coverage 83 %.                        |
| pgTAP                                        | Not run on Postgres 16 here (no Docker or Postgres on this machine). All three test files were dry-run in PGlite with stand-in pgTAP functions and pass; CI runs them for real.                                                                                                                                              |
| E2E (Playwright, Pixel 5 + desktop 1440×900) | 26 / 26 pass (2 layout-specific skips). New: full lesson flow with a wrong-then-right answer and saved progress, Hindi lesson with a Devanagari-digit answer, real catalog showing lessons under review, Courses reopening offline, axe WCAG 2.1 AA with 0 violations on Courses, the lesson (reading and check) and Review. |
| Lint, typecheck, Prettier, production build  | Clean                                                                                                                                                                                                                                                                                                                        |

Bugs found and fixed while testing: the lesson page jumped down and outlined the title on first load; the chosen class was off-screen on phones; two chapter keys clashed with concept slugs (the validator now rejects that).

## What is mocked or placeholder

- **Learners see no lessons yet.** Every lesson and question is AI-written (Hindi and Gujarati are machine translations), so all of it waits for review, as the review rules require. Courses shows "A teacher is checking this lesson".
- The lesson-player E2E tests use a fixture (`e2e/fixtures/content/`) that marks one real concept as published.
- XP, streaks and badges still show 0 (Phase 3). Attempts are stored on the device only (sync in Phase 5).

## What is missing / needs the owner

1. **Review the content.** Read it with `pnpm content build --preview && pnpm dev`, then open `/review`. Record decisions with `pnpm content approve <chapter-or-concept> --by "Your name"` and rebuild. Hindi and Gujarati need a native speaker.
2. **Apply Phase 2 to the cloud project.** The new migration and `supabase/content/content.sql` are not applied to `lkslumhmisunukwcybsf`. This machine has no keys (`.env.local` is absent), so nothing was sent to Supabase. Steps are in [supabase/README.md](../../supabase/README.md).
3. **Chapter lists.** Each subject has the one chapter that was written, not the full NCERT chapter list. The 2024–25 NCERT books are new and their full chapter lists could only be partly confirmed online, so chapter references are given only where confirmed (Class 6–8), and as learning-outcome references for Classes 1–5.
4. **Not tested against live Supabase:** the in-app review queue, `pull-reviews` and `content_coverage()` over the REST API. They are covered by the PGlite and pgTAP tests.
5. GSEB chapter mapping (Q8) is not started; GSEB and other-board learners see NCERT-aligned lessons with a note.
6. No photos or video in lessons; read-aloud depends on the phone having Hindi and Gujarati voices.

## How to test

```bash
pnpm install
pnpm content validate && pnpm content status
pnpm test
pnpm build && pnpm test:e2e
pnpm content coverage               # rewrites docs/content/coverage.md from the database
pnpm content build --preview && pnpm dev   # then open http://localhost:3000/review
```

Manual: `pnpm build && pnpm start`, start without an account in Class 6, open Learn. Every lesson shows as being checked. Approve one (`pnpm content approve g6-maths-factors-multiples --by "Me"`), rebuild and restart, and the lesson opens.

### E2E fixture

Regenerate `e2e/fixtures/content/` after changing the pack format:

```bash
pnpm content build --preview
python3 - <<'PY'
import json
pre = "public/content-preview"
cat = json.load(open(f"{pre}/catalog.json")); cat["version"] = "e2e-fixture"
for s in cat["subjects"]:
    for ch in s["chapters"]:
        for c in ch["concepts"]:
            c["published"] = ["en", "hi"] if c["slug"].startswith("g6-maths-") else []
json.dump(cat, open("e2e/fixtures/content/catalog.json", "w"), ensure_ascii=False)
for lang in ("en", "hi"):
    pack = json.load(open(f"{pre}/chapters/g6-maths-prime-time.{lang}.json"))
    pack["concepts"] = [c for c in pack["concepts"] if c["slug"].startswith("g6-maths-")]
    for c in pack["concepts"]:
        c.pop("status", None)
        c["lesson"].update(reviewedBy="E2E fixture", reviewedOn="2026-11-18")
    json.dump(pack, open(f"e2e/fixtures/content/chapters/g6-maths-prime-time.{lang}.json", "w"), ensure_ascii=False)
PY
pnpm content build
```

Screenshots: `docs/reports/phase-2/`.

## Update (Phase 3 session, 2026-11-18)

- Answer keys re-checked; one grammar fix (Class 7 neutralisation) and one odd accepted answer removed (Class 3 water, Hindi).
- Options are now shown in a fixed shuffled order per question, because the right answer was usually first.
- The owner approved Class 6 "Prime time" in all three languages; [coverage](../content/coverage.md) now shows 2 of 32 lessons published per language.
- The E2E fixture now publishes both Class 6 Maths concepts (used by the Phase 3 tests).
