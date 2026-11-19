# Phase 9 report: Evaluation

Date: 2026-11-19

## Exit criteria

| Criterion                            | Status | Evidence                                                                                                |
| ------------------------------------ | ------ | ------------------------------------------------------------------------------------------------------- |
| Docs complete                        | Met    | Pilot plan, rubrics, user and admin guides, API docs, limitations and roadmap (below).                  |
| Results template ready for the paper | Met    | [evaluation/results-template.md](../evaluation/results-template.md), one table per evaluation question. |

## Documents

| Document                                                                               | For                                                                                                                                                        |
| -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [evaluation/pilot-plan.md](../evaluation/pilot-plan.md)                                | 4-week supervised pilot: questions Q1–Q6, design, consent and ethics, procedure, usability tasks, data collected, risks                                    |
| [evaluation/rubrics.md](../evaluation/rubrics.md)                                      | R1 task success, R2 AI answer quality (with inter-rater check), R3 content quality (the approval checklist), R4 child questionnaire and SUS, R5 interviews |
| [evaluation/results-template.md](../evaluation/results-template.md)                    | Tables to fill in after the pilot                                                                                                                          |
| [guides/learner-and-parent.md](../guides/learner-and-parent.md)                        | Learners and parents: setup, learning, study tools, offline, consent and privacy                                                                           |
| [guides/teacher.md](../guides/teacher.md)                                              | Teachers: classes, codes, dashboard, heatmap, practice sets, CSV                                                                                           |
| [guides/admin-and-reviewer.md](../guides/admin-and-reviewer.md)                        | Roles, content review, admin screen, operations                                                                                                            |
| [api.md](../architecture/api.md)                                                       | HTTP endpoints and database functions                                                                                                                      |
| [limitations-and-roadmap.md](../project/limitations-and-roadmap.md)                    | What the MVP doesn't do, and what comes next                                                                                                               |
| [deployment.md](../operations/deployment.md), [security.md](../operations/security.md) | Operations and the security review (phases 7–8)                                                                                                            |

## MVP acceptance criteria (requirements §6)

| #   | Criterion                                                                                                  | Status                                                                                                                                                                                      |
| --- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Install, onboard in Hindi, take a placement test, start a Gr 4 Maths lesson on a throttled Android phone   | Built and tested (onboarding E2E in Hindi, placement and lessons E2E; Lighthouse on throttled mobile). Gr 4 Maths lessons are published.                                                    |
| 2   | Download Gr 4 Maths, airplane mode: lessons, quizzes, offline tutor; sync without duplicates               | Built and tested (airplane-mode E2E, sync tests). Gr 4 Maths can be downloaded.                                                                                                             |
| 3   | Chat Tutor answers a Gr 7 Science doubt in Gujarati with a citation and refuses an off-topic adult request | Built; refusal tested (red-team set); a grounded answer with citations was verified live with Gemini in Hindi, not yet in Gujarati. Gr 7 Science lessons are published, so citations exist. |
| 4   | Teacher creates a class, student joins with the code, teacher sees the heatmap                             | Built and tested (RLS tests, E2E with CSV).                                                                                                                                                 |
| 5   | Coverage dashboard shows an honest Grade × Subject × % complete table                                      | Built (`/admin` → Content coverage, from `content_coverage()`).                                                                                                                             |

All five are built, and all 96 lessons are published (AI review delegated by the owner on
2026-11-19), so every scenario can be demonstrated on the live site.

## Not done

- The pilot itself (needs schools, consent and reviewed content; plan ready).
- Native-speaker review of Hindi and Gujarati (content and app text).
