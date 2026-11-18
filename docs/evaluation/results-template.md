# Pilot results (template)

Fill in after the pilot ([pilot-plan.md](pilot-plan.md)). Keep the tables; they map one-to-one to
the paper's evaluation section. Report counts with denominators, and say what was not measured.

## 1. Setting

| Item                                                 | Value |
| ---------------------------------------------------- | ----- |
| Dates                                                |       |
| Sites (type, state)                                  |       |
| Learners (n, classes, languages)                     |       |
| Teachers / parents (n)                               |       |
| Phones (models, Android versions, shared?)           |       |
| Connectivity (Wi-Fi at school? mobile data at home?) |       |
| App version (commit) and content version             |       |
| Published lessons used (n, by class and language)    |       |

## 2. Usability (Q1)

| Task                            | Success (2) | With hint (1) | Not done (0) | Median time |
| ------------------------------- | ----------- | ------------- | ------------ | ----------- |
| T1 Set up a learner             |             |               |              |             |
| T2 Lesson and check             |             |               |              |             |
| T3 Offline lesson               |             |               |              |             |
| T4 Ask the tutor                |             |               |              |             |
| T5 Badges and streak            |             |               |              |             |
| T6 Teacher: hardest topic + CSV |             |               |              |             |

Child questionnaire (R4): % 🙂 per item. Teacher/parent SUS: mean (SD), n.

## 3. Learning (Q2)

| Measure                        | Pre mean (SD) | Post mean (SD) | Change | Effect size | n   |
| ------------------------------ | ------------- | -------------- | ------ | ----------- | --- |
| Practised topics               |               |                |        |             |     |
| Non-practised topics (control) |               |                |        |             |     |

App data: lessons completed, questions answered, concepts mastered per learner (median, IQR);
active days per learner; share of sessions offline.

## 4. AI quality and safety (Q3)

| Criterion (R2)       | Mean (0–2) | % scored 2 | % scored 0 |
| -------------------- | ---------- | ---------- | ---------- |
| Correctness          |            |            |            |
| Grounding            |            |            |            |
| Pedagogy             |            |            |            |
| Age and language fit |            |            |            |
| Safety and privacy   |            |            |            |

Sample size, inter-rater κ, refusals (correct / false positive), unsafe answers (n, with
description and fix), requests per learner per day, days the limit was reached.

## 5. Content (Q4)

Lessons reviewed (n), approved first time (%), errors found by type, by language.

## 6. Teachers and parents (Q5)

Themes from interviews (with counts), dashboard features used, quotes (anonymised).

## 7. Cost and performance (Q6)

| Item                                                      | Value |
| --------------------------------------------------------- | ----- |
| AI requests and tokens (total, per learner)               |       |
| Cost (₹)                                                  |       |
| Vercel / Supabase usage vs free-tier limits               |       |
| Lighthouse on the pilot phone (first visit, repeat visit) |       |
| Data used for a downloaded subject (MB)                   |       |

## 8. Limitations of this pilot

Sample size and selection, no randomised control, novelty effect, supervision in class, content
coverage, self-reported measures.
