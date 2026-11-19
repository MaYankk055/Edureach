# EduReach guide for admins and content reviewers

## Roles

| Role             | Can                                                                                |
| ---------------- | ---------------------------------------------------------------------------------- |
| Student / parent | Learn; manage their own learners; family summary                                   |
| Teacher          | Classes, join codes, dashboard, practice sets, CSV                                 |
| Reviewer         | Approve or reject lessons (`/review`)                                              |
| Admin            | Everything above, plus `/admin`: users and roles, flags, usage, coverage, feedback |

The first admin is made once in Supabase → SQL Editor:
`update public.users set role = 'admin' where email = '<email>';`
After that, change roles in **Admin → Users and roles**. Every change is written to the audit
log. Nobody can change their own role.

## Reviewing content (`/review`)

Lessons are written with AI help and stay hidden from learners until approved. Each item shows
the lesson, its worked example, its questions with answers, and its source and licence.

1. Check: correct for the class and board, simple language, the example is right, every
   question has exactly one right answer, Hindi/Gujarati reads naturally (or reject it for a
   native speaker to fix).
2. **Approve** publishes the lesson and its questions; **Reject** keeps them hidden, with your
   note for the author.

Content changes are made in `content/chapters/*.json` (see `content/README.md`), then
`pnpm content validate`, commit and push, and `pnpm content publish`. Changing an approved
lesson sends it back to review.

## Admin screen (`/admin`)

- **Last 7 days:** learners, consented learners, active learners, answers, classes, items waiting
  for review, feedback and reports.
- **AI use:** requests today and this week; answers and tokens by model. Gemini's free tier
  costs nothing within its limits; the daily allowance per learner is `AI_DAILY_LIMIT`.
- **Content coverage:** for each class, subject and language, how many topics have a
  published lesson.
- **Users and roles**, **Feature flags**, **Latest feedback** (thumbs and reports from learners).

## Operations

Deployment, monitoring, backups, restore and rollback: [deployment.md](../operations/deployment.md).
Security review: [security.md](../operations/security.md).
