# Phase 6 report: Roles

Date: 2026-11-19

## Exit criteria

| Criterion                 | Status        | Evidence                                                                                                                                                                                                                                                                          |
| ------------------------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Role-based RLS tests pass | Met (locally) | `src/lib/roles/rls.test.ts`: 20 tests on the real migrations in PGlite, run as each signed-in user (parent, other parent, teacher, other teacher, admin, anonymous). `supabase/tests/roles.test.sql`: 16 pgTAP checks for CI (dry-run in PGlite with stand-in assertions: 16/16). |
| CSV export works          | Met           | `e2e/roles.spec.ts` (phone and desktop): a teacher opens a class and downloads the CSV; the test reads the file and checks the header and rows, including a name with a comma. Unit tests cover quoting, the Excel BOM and formula injection.                                     |

## What was built

| Role       | Screen                      | What it does                                                                                                                                                                                                                                                                                                                  |
| ---------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Teacher    | `/teach`                    | Classes with their join codes; create a class (the code is drawn on the server).                                                                                                                                                                                                                                              |
| Teacher    | `/teach/class?id=`          | Join code (copy, replace); learners with last activity, answers and accuracy in the last 7 days, topics mastered; remove a learner; mastery heatmap (learner × topic, with text for screen readers); topics to revisit; set practice from a chapter's topics with an optional date and see who has started; **Download CSV**. |
| Parent     | `/family`                   | Each child's last 7 days in plain words: days active, questions, accuracy, lessons, topics learned and topics needing help, plus three tips. Works offline from the phone's own log; when online it also reads the account copy (other phones) and keeps it for offline viewing.                                              |
| Learner    | `/class-board` ("My Class") | Join a class with the code, see practice set by the teacher (links straight into practice), leave a class, and the opt-in Class Board (XP this week of classmates who chose to appear).                                                                                                                                       |
| Admin      | `/admin`                    | Last 7 days at a glance, AI requests and tokens by model, content coverage, users and roles (search, change role; self-change disabled), feature flags, latest feedback.                                                                                                                                                      |
| Reviewer   | `/review`                   | From Phase 2; now linked in the menu.                                                                                                                                                                                                                                                                                         |
| All adults | Menu                        | A "For grown-ups" section shows the screens the account's role can open. Onboarding offers **Parent or guardian** as well as Teacher; a teacher goes straight to their classes.                                                                                                                                               |

Database (`supabase/migrations/20261122000000_roles.sql`): `assignments` table with RLS; `create_class`, `new_join_code`, `class_progress`, `assignment_progress`, `class_board`, `my_classes`, `learner_week`, `admin_overview` functions; role changes written to `audit_log` by a trigger. Design notes: ADR-0019.

### Privacy rules checked by the tests

- A teacher sees only learners in their own classes, and only aggregates: never `profiles`, `xp_events` or `consents` rows. Another teacher sees nothing.
- Only a learner with guardian consent can join a class; a guardian can't join someone else's child.
- The Class Board shows opted-in members only, without profile ids, to the class and its teacher only. Off by default.
- Only the owning account sees a child's week.
- Nobody can make themselves reviewer or admin; admin changes are audited; only admins read the audit log.

## Bugs found and fixed

- Supabase requests made by the service worker bypassed the E2E mocks (tests now route at the browser-context level). The service worker never caches Supabase responses (network-only), confirmed while investigating.
- An offline E2E test could go offline before the service worker had stored the catalog; it now waits for the cache.
- The Class Board would have marked every child of the same account as "you"; it now marks only the active learner.

## Test results (local, 2026-11-19)

| Suite                            | Result                                                                                  |
| -------------------------------- | --------------------------------------------------------------------------------------- |
| Unit + DB (Vitest)               | 176 / 176 (30 new: 20 RLS, 10 CSV/report/summary)                                       |
| E2E (phone + desktop)            | 58 / 58 passed (3 consecutive runs), 2 layout skips; axe 0 violations on the class page |
| Lint, typecheck, Prettier, build | Clean                                                                                   |

CI now builds the E2E app with a placeholder Supabase URL so the signed-in screens are tested there too (every Supabase request is mocked).

Screenshots: [desktop](phase-6/teacher-class-desktop.png) · [phone](phase-6/teacher-class-android.png).

## Needs the owner / not done

1. **Two migrations are not applied in the cloud:** `20261120000000_content_publish` and `20261122000000_roles` (the Supabase connector request was refused both times). Paste each file into Dashboard → SQL Editor and run it, in that order. Until then the teacher, parent-online, Class Board and admin screens get errors from the cloud.
2. An **admin account** has to be made once by hand: `update public.users set role = 'admin' where email = '<your email>';` in the SQL Editor.
3. **Hindi and Gujarati** texts for the new screens are machine-written and need a native speaker's review.
4. Not built: assigning a _quiz_ with a fixed question set (assignments are practice sets over topics; progress counts answers to those topics since the work was set); parent summaries by e-mail; badges and lesson progress are still device-only, so the teacher and parent views count answers, XP and mastery but not badges.
5. Not tested live against the cloud with real accounts (needs item 1).
