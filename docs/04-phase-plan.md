# Phase plan and exit criteria

Each phase ends with a report: what was built, what is mocked, what is missing, how to test it.

| Phase | Deliverable | Exit criteria |
|---|---|---|
| 0 Planning | Requirements, architecture and ER diagrams, ADRs, repo, CI | CI green; owner answers to open questions Q1–Q8 |
| 1 Foundation | PWA shell, design system, i18n (en/hi/gu), Supabase schema + RLS, auth (Google/Email/Phone/guest), onboarding, profile switch | Onboarding works end to end in all 3 languages; RLS tests pass; Lighthouse a11y ≥ 90 |
| 2 Content | Content JSON schema, pipeline stages, seed slice (Gr 1–5 Maths/EVS, Gr 6–8 Maths/Science), lesson player, question bank, review queue | Every seeded item has source and licence; coverage table generated from the DB |
| 3 Learning engine | Practice, placement test, BKT mastery, recommendations, spaced repetition, XP, streaks, badges | Engine unit tests ≥ 90 % line coverage; deterministic on device and server |
| 4 AI tools | Provider adapter, RAG, Chat Tutor, Homework, Quiz Generator, Summarizer, Photo Solution, guardrails, rate limits | Mock-provider tests pass; red-team prompt set refused; daily limit enforced |
| 5 Offline | Service worker, packs + downloads, Dexie, sync queue, offline tutor, offline UX | Playwright airplane-mode E2E passes; no duplicate attempts after resync |
| 6 Roles | Teacher dashboard and join codes, parent summary, reviewer and admin tools, opt-in class leaderboard | Role-based RLS tests pass; CSV export works |
| 7 Quality | Unit/E2E/offline tests, a11y audit, perf tuning, security review, content spot-checks | Lighthouse ≥ 90 across categories on throttled mobile; OWASP checklist complete |
| 8 Deployment | Prod Supabase + Vercel, domain/HTTPS, env config, CD, Sentry, backups, smoke tests | Live URL; smoke tests green; restore drill documented |
| 9 Evaluation | Pilot plan, rubrics, user/admin guides, API docs, limitations, roadmap | Docs complete; results template ready for the paper |
