# EduReach AI — Requirements (Phase 0)

Status: **v1.0 (restart)** · Owner: Ved Mungra · Last updated: 2026-11-18

> Restarted on 2026-11-18 with a new brand and a layout modelled on the reference screenshots. The earlier build is archived on branch `archive/notebook-v1`. Owner decisions from 2026-11-17 (free tiers, auth methods, content licensing) still apply.

## 1. Problem and goal

Children in rural and underserved India often study on shared, low-cost Android
phones with patchy 2G/3G connectivity. Most AI-tutor apps assume an always-on
connection, a single literate user per device and Grades 6–12 only.

**Goal:** a free, offline-first PWA that delivers a structured Grade 1–12
curriculum (NCERT/NEP 2020 aligned) in Indian languages, with adaptive practice
and AI tutoring that degrades gracefully to on-device fallbacks when offline.

## 2. Scope

### 2.1 In scope for the MVP (vertical slice)

| Area                              | MVP scope                                                                                     |
| --------------------------------- | --------------------------------------------------------------------------------------------- |
| Grades/subjects with real content | Gr 1–5 Maths + EVS; Gr 6–8 Maths + Science; Gr 9–10 Maths + Science **only if time allows**   |
| Languages                         | English, Hindi, Gujarati (UI + content)                                                       |
| Boards                            | CBSE / NCERT-aligned first; GSEB mapping where chapters align; others listed as "coming soon" |
| AI tools                          | Chat Tutor, Homework, Quiz Generator, Chapter Summarizer, Photo Solution                      |
| Offline                           | App shell, downloadable packs, offline practice, offline retrieval tutor, sync queue          |
| Roles                             | Student, Parent, Teacher, Reviewer, Admin                                                     |

### 2.2 Out of scope for the MVP (architecture must allow it later)

- Real content for Gr 11–12 and non-slice subjects (the curriculum tree will exist, marked 0 % complete).
- Phase 2+ languages (Marathi, Tamil, Telugu, Bengali, Kannada, Malayalam, Punjabi, Odia, Urdu, Assamese).
- Native Android app, SMS/IVR channels, live classes, payments (the product is free).
- The on-device LLM (WebLLM/Transformers.js) ships as an **experimental toggle** only.

## 3. Users and roles

| Role              | Primary needs                                                       | Auth                                  |
| ----------------- | ------------------------------------------------------------------- | ------------------------------------- |
| Student (Gr 1–12) | Learn, practise, ask doubts, often offline, often on a shared phone | Guest, Google, Email OTP; profile PIN |
| Parent/Guardian   | Consent for minors, weekly progress in simple language              | Google/Email                          |
| Teacher/Volunteer | Classes, join codes, mastery heatmap, assign quizzes, CSV export    | Google/Email                          |
| Content Reviewer  | Approve/edit AI-generated and translated content; licence tracking  | Invited account                       |
| Admin             | Users, coverage, AI cost, feature flags, reports                    | Invited account                       |

One **account** (auth user) can own several **profiles** (siblings on one phone).
Profile switching uses a 4-digit PIN; the PIN gates profile switching only and is not a security boundary.

## 4. Functional requirements

IDs are used in tests and in the traceability matrix (`docs/traceability.md`, Phase 7).

### FR-AUTH: Authentication and onboarding

- FR-AUTH-1 Passwordless login with tabs: Google OAuth, Email 6-digit code, Phone. **Phone SMS OTP is deferred** (needs a paid SMS provider; owner decision 2026-11-17): the tab is shown as "soon" behind a feature flag so it can be enabled later.
- FR-AUTH-2 Guest mode with local-only progress (IndexedDB); "save your progress" upgrade path merges local data into the new account.
- FR-AUTH-3 Optional class join code (e.g. `EDU123`) at onboarding or later.
- FR-AUTH-4 Onboarding: language (icon and audio) → grade → board → short placement test per subject (skippable). The sign-in screen also offers the three launch languages at the top, with a speaker icon that reads the choice aloud.
- FR-AUTH-5 Parental consent for users under 18 (DPDP Act 2023, s.9): verifiable consent recorded before any personal data leaves the device.
- FR-AUTH-6 Multiple student profiles per device with PIN switch.

### FR-SHELL: App shell (layout follows the reference screenshots; brand is original, see `docs/design/design-system.md`)

- FR-SHELL-1 **Desktop/tablet (≥ 1024 px):** persistent left sidebar with "Learn" (Home, Courses), "Study tools" (Ask Tutor, Homework Help, Quiz Maker, Photo Solve, Chapter Notes, Downloads) and "My progress" (My Badges, Class Board). Tools with history (Tutor, Homework, Photo) open a second column listing past conversations grouped by date, with a "New question" button.
- FR-SHELL-2 **Phone (< 1024 px):** top bar with a Menu button that opens the same sidebar as a drawer, plus a bottom tab bar (Home, Learn, Ask, Badges, Me) with icon and word, sized for small hands. History is a sheet inside the tool.
- FR-SHELL-3 Top bar: online/offline pill (offline says what still works), streak, XP, language switcher, avatar menu (switch learner, settings, sign out).
- FR-SHELL-4 Home / tool landing: localized greeting with the learner's name, Class / Board / Language selectors, and large quick-action cards (Continue learning, Quick quiz, Photo solve, Ask by voice).
- FR-SHELL-5 Usage meter in the sidebar: "AI helper today n / 30" with a plain explanation that lessons and practice are unlimited. No paid plan, no upgrade button.
- FR-SHELL-6 Sidebar footer: Help & FAQ, Privacy, Terms.

### FR-CUR: Curriculum and lesson player

- FR-CUR-1 Hierarchy: Grade → Subject → Chapter → Concept → Lesson.
- FR-CUR-2 Full Grade 1–12 subject tree plus Foundation Basics and bridge courses (structure for all; content for the slice).
- FR-CUR-3 Lesson player: objectives, short text, images, TTS narration, optional low-bandwidth video, worked examples, key terms, 3-question check.
- FR-CUR-4 Every content item stores source URL, licence, attribution and review status.

### FR-AI: AI tools (server-side LLM; each with an offline fallback)

| ID      | Tool               | Online                                                                                 | Offline fallback                                                  |
| ------- | ------------------ | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| FR-AI-1 | Chat Tutor         | Socratic, grade-banded, RAG with lesson citations, history by date, voice in/out       | BM25 retrieval over downloaded packs plus scripted guided hints   |
| FR-AI-2 | Homework           | Step-by-step method, final answer only on request                                      | Matching worked examples from packs                               |
| FR-AI-3 | Quiz Generator     | MCQ, fill-in and short-answer questions with explanations, feeding the adaptive engine | Downloaded question bank                                          |
| FR-AI-4 | Photo Solution     | Vision model reads the problem and explains it in the chosen language                  | Queue the photo and show a clear "will solve when online" message |
| FR-AI-5 | Chapter Summarizer | Key points, glossary, flashcards                                                       | Pre-generated summaries in the pack                               |
| FR-AI-6 | All tools          | Report-a-problem, thumbs up/down, moderation, rate limit                               | —                                                                 |

### FR-ADAPT: Adaptive engine

- FR-ADAPT-1 Per-concept mastery via Bayesian Knowledge Tracing (BKT), see ADR-0006.
- FR-ADAPT-2 Prerequisite graph; next-best-lesson recommendation.
- FR-ADAPT-3 Spaced-repetition revision queue; weak-area detection and remedial suggestions.
- FR-ADAPT-4 Placement test and periodic re-assessment.
- FR-ADAPT-5 The engine is a pure TypeScript module that runs identically on device and server.

### FR-GAME: Gamification (gentle)

- XP for lessons, quizzes and streaks; daily streak with a "rest day" grace; badges; opt-in class-only leaderboard. No public ranking of minors, no loss-aversion pressure, no ads.

### FR-I18N: Multilingual

- Key-based message files; ICU plurals; Noto Sans (Devanagari, Gujarati) fonts; language-specific TTS/STT with graceful fallback.
- Machine-translated content is flagged `pending_review` until a human approves it.

### FR-OFF: Offline-first

- FR-OFF-1 Precached app shell; works in airplane mode after first load.
- FR-OFF-2 Downloads screen: Grade/Subject/Language packs with size estimates (target < 50 MB per subject per grade, excluding video), resumable background download, storage management, data-saver mode.
- FR-OFF-3 Sync queue: attempts are append-only; settings are last-write-wins; all write endpoints are idempotent (client-generated UUID keys).
- FR-OFF-4 Offline tutor via on-device retrieval; on-device LLM as an experimental flag.

### FR-ROLE: Teacher, parent, reviewer, admin

- Teacher: classes, join codes, mastery heatmap, weak concepts, assign quizzes, CSV export.
- Parent: weekly summary in simple language (viewable offline once synced).
- Reviewer: review queue, approve/reject/edit, licence and source tracking.
- Admin: users, content-coverage dashboard, AI usage and cost, feedback, feature flags.

### FR-SAFE: Safety, privacy, accessibility

- Minimal data, no ads, no third-party trackers, privacy-friendly analytics only.
- LLM guardrails (provider-side safety settings plus our own checks): topic and age filter, prompt-injection defences, PII redaction, input and output moderation, rate limiting.
- Privacy Policy, Terms, data export, account deletion.
- WCAG 2.1 AA; 48 px touch targets; icon-first nav; high-contrast and dyslexia-friendly font options; voice-first mode for Gr 1–3.

## 5. Non-functional requirements

| ID    | Requirement                                                                                               | How it is verified                                                                                              |
| ----- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| NFR-1 | First load < 3 s on simulated "Slow 3G"; app shell < 2 MB                                                 | Lighthouse CI with throttling, bundle analyzer budget in CI                                                     |
| NFR-2 | Lighthouse Performance, Accessibility and Best Practices ≥ 90; installable PWA                            | Lighthouse CI assertions                                                                                        |
| NFR-3 | Android 8+ Chrome, desktop Chrome, Firefox, Safari                                                        | Playwright projects (Chromium, Firefox, WebKit) plus manual check on a real low-end device                      |
| NFR-4 | Security: OWASP Top 10, RLS on every table, Zod on every input, CSRF, secrets in env, dependency scanning | CI (`pnpm audit`, CodeQL), RLS test suite, Phase 7 review                                                       |
| NFR-5 | Observability: structured JSON logs, Sentry, basic usage dashboard                                        | Phase 8 smoke test                                                                                              |
| NFR-6 | Runs on free tiers for the demo                                                                           | Gemini API free tier for LLM, vision and embeddings; Phone OTP deferred; free-tier limits re-checked in Phase 8 |

## 6. Acceptance criteria for the MVP demo

1. A new user on a throttled Android Chrome can install the PWA, onboard in Hindi, take a placement test and start a Gr 4 Maths lesson.
2. After downloading the Gr 4 Maths pack, the user goes to airplane mode and can complete lessons and quizzes and ask the offline tutor; progress syncs without duplicates when back online.
3. Chat Tutor answers a Gr 7 Science doubt in Gujarati with a citation to the lesson and refuses an off-topic adult request.
4. A teacher creates a class, a student joins with the code, and the teacher sees the mastery heatmap.
5. The coverage dashboard shows an honest Grade × Subject × % complete table.

## 7. Risks

| Risk                                                      | Impact                          | Mitigation                                                                                                                                    |
| --------------------------------------------------------- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| LLM free-tier quota exhausted (per-project daily limits)  | Tools unavailable during a demo | Per-user daily cap, response caching, offline fallback shown automatically on 429, kill switch flag                                           |
| Free-tier provider may use inputs to improve its products | Privacy of minors               | PII redaction before every call, no names/ids in prompts, disclosed in the Privacy Policy, switch to a paid no-training tier for a real pilot |
| Hallucinated or incorrect answers for children            | Harm, loss of trust             | RAG grounding, citations, Socratic mode, reviewer spot-checks, accuracy rubric                                                                |
| Content licensing (NCERT redistribution)                  | Legal                           | Link-out where redistribution is unclear; store licence per item; see ADR-0009                                                                |
| Indic TTS/STT quality varies by browser                   | Poor voice UX                   | Feature-detect; show text fallback; evaluate Bhashini                                                                                         |
| iOS Safari storage eviction                               | Lost offline packs              | `navigator.storage.persist()`, re-download prompts                                                                                            |
| Scope (Gr 1–12 × 3 languages)                             | Slip                            | Vertical slice first; honest coverage table                                                                                                   |

## 8. Open questions (need the product owner's decision)

Tracked in `docs/project/open-questions.md`.
