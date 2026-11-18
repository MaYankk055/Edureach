# Pilot plan

A small, supervised pilot to find out whether EduReach is usable and useful for its intended
learners, before any wider release. It produces the numbers in [results-template.md](results-template.md).

## Questions the pilot answers

| #   | Question                                                                                           | Measured by                                                              |
| --- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Q1  | Can learners in classes 1–8 use the app on their own phones, in their language, including offline? | Task success (R1), child usability questionnaire (R4), observation notes |
| Q2  | Do learners improve on the topics they practise?                                                   | Pre/post quiz on pilot topics; mastery from the app                      |
| Q3  | Are AI answers correct, grounded in the lessons and safe for children?                             | AI answer rubric (R2) on a sample of real exchanges; refusal log         |
| Q4  | Is the content correct and clear?                                                                  | Content rubric (R3) on every published lesson                            |
| Q5  | Do teachers and parents find the dashboards useful?                                                | Teacher/parent interviews (R5), dashboard use                            |
| Q6  | Does it run within free tiers and on low-end phones?                                               | `/admin` usage, Vercel/Supabase usage, page load on the pilot phones     |

## Design

- **Sites:** 1–2 schools or community learning centres (Gujarat preferred, for Gujarati and Hindi).
- **Participants:** 30–60 learners in classes 4–7 (2 classes), their 2–4 teachers, 10–20 parents.
- **Length:** 4 weeks. Week 0 set-up and pre-test; weeks 1–3 use (3 × 20-minute sessions a week
  in class, plus optional home use); week 4 post-test, interviews, questionnaire.
- **Content:** only lessons approved by a human reviewer (Hindi and Gujarati checked by a native
  speaker). The pilot topics for each class must be published before week 0.
- **Comparison:** within-subject pre/post on pilot topics, plus a matched set of _non-practised_
  topics as a control for general learning during the month.

## Ethics and consent

- Written permission from the school; parents sign a consent form **and** give consent in the
  app (the app enforces this before any data leaves the phone).
- Children assent verbally in their language; they can stop at any time without consequence.
- Nicknames only; no photos of children; observation notes anonymised (L01, L02…).
- AI tools are used under supervision in class; the daily limit stays on.
- Data kept for the paper only and deleted 6 months after publication; export and deletion on
  request.
- If the institution requires it, get an ethics committee review before week 0.

## Procedure

| Week | Activity                                                                                              | Owner           |
| ---- | ----------------------------------------------------------------------------------------------------- | --------------- |
| −2   | Review and publish pilot content; set up classes; print consent forms in Hindi/Gujarati               | Owner           |
| −1   | Teacher training (45 min, [teacher guide](../guides/teacher.md)); test on the actual phones and Wi-Fi | Owner, teachers |
| 0    | Consent; install the app; pre-test (10 questions per pilot topic, on paper)                           | Teachers        |
| 0    | Usability session with 8–10 learners: tasks T1–T6 (R1), observed                                      | Owner           |
| 1–3  | Regular use; one session per week fully offline (airplane mode)                                       | Teachers        |
| 1–3  | Weekly class CSV export; sample 20 AI exchanges per week for rubric R2                                | Teachers, owner |
| 4    | Post-test (parallel form); child questionnaire (R4); teacher and parent interviews (R5)               | Owner           |
| 5    | Analysis; fill in the results template                                                                | Owner           |

## Usability tasks (R1)

| Task                                                                       | Success =                                            |
| -------------------------------------------------------------------------- | ---------------------------------------------------- |
| T1 Start the app and set up a learner in your language                     | reaches Home within 5 minutes, no help               |
| T2 Open today's lesson and finish its check                                | completes the check                                  |
| T3 Save a subject for offline use, then do a lesson in airplane mode       | lesson opens and progress is kept                    |
| T4 Ask the tutor a question about the lesson                               | gets an answer and can say which lesson it came from |
| T5 Find your badges and today's streak                                     | finds both                                           |
| T6 (teacher) Find which topic the class finds hardest and download the CSV | names the topic; file opens                          |

## Data collected

From the app (consented learners only): attempts, mastery, XP, AI request counts, feedback and
redacted AI exchanges. Outside the app: pre/post tests, questionnaires, interview notes and
observation notes. Nothing else.

## Risks

| Risk                                          | Mitigation                                                                   |
| --------------------------------------------- | ---------------------------------------------------------------------------- |
| Not enough approved content in Hindi/Gujarati | Limit the pilot to topics reviewed by week −2                                |
| Shared or missing phones                      | Pairs share a phone with sibling profiles; school tablets as a fallback      |
| Poor connectivity                             | Download subjects at school on Wi-Fi in week 0                               |
| AI free-tier limits                           | Daily allowance; offline tools still work; switch provider via `AI_PROVIDER` |
| Unsafe or wrong AI answer                     | Supervised use, report button, weekly rubric sample, guardrail logs          |
