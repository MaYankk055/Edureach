# Content pilot (Phase 3): for owner review

Date: 2026-11-19. Written by Claude (AI). **Nothing here is human-verified.** Every pilot item has
status `ai_draft_pending_review` (stored as `pending_review`, the existing review state) and is
hidden from learners unless they turn on **Settings → Beta lessons**.

## What to review

| #   | Chapter                                        | File                                                                                                    | Concepts | Questions | Calc checks | HOTS |
| --- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------- | -------: | --------: | ----------: | ---: |
| 1   | Class 2 Mathematics – Addition and Subtraction | [g2-maths-addition-and-subtraction.json](../../content/chapters/g2-maths-addition-and-subtraction.json) |        3 |        36 |          30 |    – |
| 2   | Class 5 EVS – Plants and Animals               | [g5-evs-plants-and-animals.json](../../content/chapters/g5-evs-plants-and-animals.json)                 |        3 |        36 |           – |    – |
| 3   | Class 8 Science – Force and Pressure           | [g8-science-force-and-pressure.json](../../content/chapters/g8-science-force-and-pressure.json)         |        3 |        36 |          14 |    – |
| 4   | Class 10 Mathematics – Quadratic Equations     | [g10-maths-quadratic-equations.json](../../content/chapters/g10-maths-quadratic-equations.json)         |        3 |        36 |          22 |    6 |
| 5   | Class 12 Physics – Current Electricity         | [g12-physics-current-electricity.json](../../content/chapters/g12-physics-current-electricity.json)     |        3 |        36 |          27 |    5 |

Each concept has: 2–4 objectives, an explanation, at least 2 worked examples, key terms, a
common-mistakes note, a rural-India example, a 3-question quick check and a 9-question bank (3 easy,
3 medium, 3 hard) mixing MCQ, true/false, fill-in and short answer, each with hint, explanation,
difficulty level and cognitive level. Each chapter has a summary, glossary and 8–10 flashcards.
English only: Hindi and Gujarati come in Phase 5, after you approve the English.

## Screenshots (phone width, Beta on)

|                                                                 |                                                 |
| --------------------------------------------------------------- | ----------------------------------------------- |
| ![Settings: Beta lessons](content-pilot/0-settings-beta.png)    | ![Class 2 lesson](content-pilot/1-class2.png)   |
| ![Class 5 lesson](content-pilot/2-class5.png)                   | ![Class 8 lesson](content-pilot/3-class8.png)   |
| ![Class 10 lesson, KaTeX formulas](content-pilot/4-class10.png) | ![Class 12 lesson](content-pilot/5-class12.png) |
| ![Quick-check question](content-pilot/6-check-question.png)     |                                                 |

## Sources and licences

- **Text is original.** No NCERT or other textbook text is reproduced. Every lesson links to the
  official NCERT site ("Read the official NCERT chapter").
- **Fact checks:** Wikipedia articles (CC BY-SA 4.0) are cited per concept as the reference the facts
  were checked against; no Wikipedia text is copied. All 21 Wikipedia URLs returned HTTP 200 on 2026-11-19.
- **NCERT deep links need verification.** ncert.nic.in was unreachable from the build machine
  (connection and certificate errors), so every chapter links to the textbook portal
  `https://ncert.nic.in/textbook.php` rather than a chapter PDF.
- **OpenStax is not CC BY any more.** The pages checked (College Physics 2e, Algebra and
  Trigonometry 2e) say **CC BY-NC-SA 4.0** and "may not be used to train large language models or be
  ingested into generative AI offerings without OpenStax's prior written permission". The pilot
  therefore does not use OpenStax. **Decision needed** before any OpenStax material is adapted.

## Quality gates (Phase 6, already running)

`pnpm content validate` fails the build when a schema-v2 chapter misses any template part, a
question lacks a level, cognitive tag or hint, a numeric answer has no calc check, a calc does not
recompute (safe evaluator, rounding-aware), the reading level exceeds the grade band, or lesson text
overlaps reference text in `content/reference/*.txt` (8-word shingles, 15% threshold; the folder is
empty until reference text is added). During the pilot the gates caught 8 real problems in Class 10
(calcs that verified a root but not the stated answer, and two definitional answers), which were fixed.

## Known issues to decide

1. **Class 8 "Force and Pressure" is from the older textbook.** The current NCERT book (Curiosity 8)
   may not have a chapter by that name; see [curriculum_discrepancies.md](../../curriculum_discrepancies.md) §1.
2. **Short-answer questions** are marked by matching the typed answer (with accepted alternatives), so
   they are written to have a one-word or one-number answer. Open-ended answers would need AI or teacher marking.
3. **Class 2** uses dot, square and number-line diagrams drawn by the app; there are no picture
   illustrations yet.
