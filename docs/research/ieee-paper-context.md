# EduReach AI: context for an IEEE research paper

Prepared on 2026-11-19 from the repository, its reports and the live deployment. Every number below
was measured or counted from the code and data; anything not yet measured is marked
**[not measured]**. Citations to prior work are marked **[cite]**: they must be added from real,
checked sources. Author names, affiliations and funding are left for the authors.

---

## 1. One-paragraph summary (for the abstract)

EduReach AI is a free, offline-first progressive web app (PWA) that gives children in Classes 1–12
in India a structured, NCERT-aligned curriculum in English, Hindi and Gujarati, with adaptive
practice and an AI tutor designed for low-end shared Android phones and intermittent 2G/3G
connectivity. Learning content is delivered as small static JSON packs cached by a service worker;
a Bayesian Knowledge Tracing (BKT) model with spaced repetition runs entirely on the device and is
recomputed identically on the server after synchronisation. AI tools (chat tutor, homework help,
quiz and notes generation, photo-based question explanation) are grounded in reviewed lesson text by
lexical retrieval, gated by guardian consent and a per-learner daily allowance, protected by
multilingual input/output screening and PII redaction, and fall back to on-device versions offline.
All AI-written content passes a human-in-the-loop review workflow with automated quality gates
(schema, recomputed arithmetic, reading level, copy detection) before learners see it. The deployed
system scores 99–100 on all four Lighthouse categories on 11 screens under throttled mobile
conditions and refuses 30/30 red-team prompts in three languages. A classroom pilot to measure
learning outcomes is designed but **not yet run**.

## 2. Suggested titles

1. _EduReach: An Offline-First, Multilingual Adaptive Learning Platform with Safe Generative-AI
   Tutoring for Low-Connectivity Classrooms in India_
2. _Designing Child-Safe, Offline-Capable AI Tutoring for Shared Low-End Devices: The EduReach System_
3. _From Curriculum to Classroom on 2G: Architecture and Evaluation of an Offline Adaptive Tutor_

Possible IEEE venues: IEEE Transactions on Learning Technologies (TLT), IEEE ICALT, IEEE TALE,
IEEE EDUCON, IEEE FIE, IEEE GHTC (humanitarian technology). Use the IEEE conference template
(`IEEEtran`) and the venue's page limit.

## 3. Problem and motivation

- Many children in rural and low-income India study on **shared, low-cost Android phones** with
  **patchy 2G/3G** connections. [cite: ASER report / NSSO / TRAI data, checked]
- Most AI tutoring apps assume **always-on connectivity**, **one literate user per device** and
  **English or Classes 6–12 only**.
- Generative AI raises **child-safety and privacy** concerns (harmful output, prompt injection,
  personal data leaving the device). India's **DPDP Act 2023, s.9**, requires verifiable parental
  consent before processing children's personal data.
- Free LLM tiers are **unreliable** (quota, latency spikes, model retirement), so a deployable
  system must degrade gracefully.

**Research questions you can frame the paper around**

- RQ1: How can a curriculum-scale learning platform remain fully usable offline on low-end devices?
- RQ2: How can generative AI tutoring be made safe for children and robust to free-tier unreliability?
- RQ3: How can AI-generated curriculum content be produced at scale while keeping humans in control
  of quality?
- RQ4 (future, needs the pilot): Does adaptive practice with the system improve learning?

## 4. Contributions (claim only these until the pilot is done)

1. **An offline-first architecture** for a Class 1–12 multilingual curriculum: static, versioned
   content packs; service-worker caching; an on-device learning engine; an idempotent sync queue.
2. **A deterministic, device–server-identical adaptive engine** (BKT + spaced repetition) whose
   results on the phone and in Postgres are tested to match exactly.
3. **A safe, resilient AI tutoring pipeline**: consent gating, daily allowance, multilingual
   input/output screening, PII redaction, prompt-injection defences, retrieval grounding with
   citations, offline fallbacks, and _hedged_ requests across several LLM models.
4. **A human-in-the-loop content pipeline with machine-checkable quality gates** (recomputed
   arithmetic, reading level by grade band, shingle-based copy detection, template completeness),
   plus a "Beta" channel that exposes drafts only when a learner opts in.
5. **An open, measured implementation**: Lighthouse 99–100, WCAG 2.1 AA (axe) on 18 screens,
   193 unit/DB tests and 70 end-to-end tests.

## 5. Related work (to research and cite)

Do not cite from memory; find and check each source. Topics to cover:

- Intelligent tutoring systems and Bayesian Knowledge Tracing (Corbett and Anderson, 1994) [cite];
  Elo-based and deep knowledge tracing alternatives [cite].
- Spaced repetition (SM-2 / Leitner) [cite].
- Offline-first and low-bandwidth ed-tech (e.g. Kolibri / Learning Equality, offline Khan Academy
  distributions, DIKSHA) [cite].
- LLM tutors in education (e.g. Khanmigo-style tutors, Socratic prompting) and their risks
  (hallucination, over-helping) [cite].
- Child safety and guardrails for LLMs; prompt injection [cite].
- Retrieval-augmented generation (Lewis et al., 2020) [cite].
- Multilingual / Indic NLP for education [cite].
- NEP 2020 and NCF 2022/2023 (Government of India) [cite].

## 6. System architecture (as built)

**Client (PWA, runs on the phone)**

- Next.js 16 (App Router, React 19), every screen prerendered as a static shell; Tailwind CSS.
- Service worker (Serwist): precached app shell; content catalog _network-first_; chapter packs
  _cache-first_ (URLs carry the catalog version, so they never go stale); API calls never cached.
- IndexedDB (Dexie): profiles, attempt log, progress, rewards, sync queue, downloaded packs, AI usage.
- On-device adaptive engine (pure TypeScript, ~10 small modules).
- On-device retrieval (MiniSearch, BM25-style) for the offline tutor and quiz/notes fallbacks.
- i18n: next-intl; English bundled, Hindi and Gujarati loaded on demand; three scripts supported;
  read-aloud via the browser's speech synthesis.
- Accessibility: text size, easy-read font, high contrast, dark mode, ≥44 px touch targets.

**Server**

- Vercel (region hnd1) serverless route handlers: `/api/ai`, `/api/sync/mastery`, `/api/health`.
- Supabase Postgres 17 with **row-level security on every table**; SECURITY DEFINER RPCs that
  re-check the caller (class dashboards, admin overview, AI allowance, content publishing).
- Auth: guest mode (local only), Google OAuth and e-mail OTP; profile PIN for shared phones (a
  convenience gate, not a security boundary).
- 7 SQL migrations; pgTAP and PGlite-based RLS tests run against the real migrations.

**Data flow highlights**

- One **account** owns several **profiles** (siblings on one phone).
- Nothing personal leaves the device until a **guardian consents**; guests stay local.
- Attempts are logged with client-generated UUIDv7 ids and synced idempotently.

Figures to draw: (1) system context diagram (device / Vercel / Supabase / LLM API), (2) the AI
request pipeline, (3) the content pipeline from authoring to learner, (4) the offline sync sequence.
Mermaid sources exist in `docs/architecture/overview.md` and `docs/architecture/diagrams/`.

## 7. Methods

### 7.1 Adaptive engine (ADR-0006)

- 4-parameter **BKT** per concept. Defaults: P(L₀) = 0.2, P(T) = 0.15, P(S) = 0.1, P(G) = 0.2
  (stored per concept in the database, so they can be fitted later).
- **Mastery**: P(known) ≥ 0.95 (about three correct answers from the default prior).
- **Unlock**: a prerequisite counts as met when its lesson check is done or P(known) ≥ 0.6.
- **Weak area**: ≥ 3 scored answers and P(known) < 0.5.
- **Retry rule**: a second answer to the same question within 10 minutes is not scored, so hints
  don't inflate mastery.
- **Spaced repetition** after first mastery: gaps 1, 3, 8, 20 … days (×2.5, capped at 60 days);
  a wrong answer resets the gap to 1 day.
- **Practice difficulty** targets 0.2 + 0.6 × P(known).
- **Recommendation order**: due reviews (most overdue first) → weak areas → next lesson in
  curriculum order, at most one per subject.
- **Determinism / parity**: mastery is never stored on the device; it is recomputed from the
  de-duplicated, time-ordered attempt log. Parameters are rounded to 4 decimal places on the server
  so device and Postgres results match exactly (a test replays the same log through both).
- Streaks use the Indian calendar day (Asia/Kolkata) and allow one rest day.

### 7.2 AI tutoring pipeline (ADR-0005, ADR-0017)

Request path for every AI tool:
validate → authorise (account owns profile, guardian consent) → **screen input** (three languages)
→ take one unit of the **daily allowance** (default 30, atomic in Postgres; fails closed) →
**redact PII** (phone numbers, e-mails, Aadhaar-like numbers) → **retrieve** passages from
_published_ lessons only → build the system prompt (child-safety rules first and last; learner text
and sources wrapped as data; a canary string detects prompt leaks) → call the model → **screen
output** → validate JSON (quiz, notes) against the content schemas → convert any LaTeX to plain
Unicode → store the redacted exchange.

- Self-harm messages are answered with Indian helplines (Tele-MANAS 14416, CHILDLINE 1098, 112)
  and never reach the model.
- Homework mode shows the method and withholds the final answer unless the learner asks.
- **Offline / no consent / limit reached**: each tool has a non-AI fallback (retrieved lesson
  passages, a quiz from the reviewed question bank, notes built from lessons, a photo queue).

**Hedged multi-model calls (resilience to free-tier unreliability).** Measured on 2026-11-19 with
a new free-tier Gemini key: the 2.5-generation models returned HTTP 404 (retired for new users), one
model returned 503 ("high demand") on every try, and others varied from ~1 s to >30 s. The provider
therefore tries an ordered list of models and **hedges**: if no answer arrives within 3.5 s (7 s for
long JSON answers), the next model starts in parallel; busy (429/5xx), retired (404), empty or
truncated answers move on immediately; each model gets a second turn; the whole request is capped
at 28 s; losers are aborted. In a live test of 12 requests across 5 tools and 3 languages
(including quiz and notes JSON), **12/12 succeeded** with a median latency of **7.2 s** (max 8.2 s);
in a second run during heavier load, 12/12 succeeded with median 11.2 s. _[not measured: a larger
latency/availability study; a comparison with single-model calls over the same period would make a
good table.]_

### 7.3 Content pipeline and quality gates (ADR-0009, ADR-0016)

- One JSON file per chapter: concepts, lessons (blocks: text, worked example, activity, tip,
  app-drawn diagrams, LaTeX formulas), tagged questions (MCQ, true/false, fill-in, short answer),
  summary, glossary, flashcards, per-lesson sources and licences.
- **Review is per concept and per language**; a decision stores a hash of the reviewed text, so any
  later edit sends it back to review. AI-written and machine-translated text is hidden from learners
  until approved; the reviewer's identity is recorded honestly (AI-assisted reviews are labelled as such).
- **Quality gates** (the build fails on any error):
  - schema validity, unique ids, existing and acyclic prerequisites;
  - template completeness (2–4 objectives, ≥ 2 worked examples, 3-question quick check, ≥ 9-question
    bank with 3 easy / 3 medium / 3 hard, hints, cognitive-level tags, sources, summary, 8–10 flashcards);
  - **recomputed arithmetic**: every numeric answer and worked example carries an expression that a
    safe evaluator recomputes (rounding-aware); a mismatch fails the build;
  - **reading level**: average words per sentence capped per grade band (11 / 15 / 20 / 26);
  - **copy detection**: 8-word shingle overlap with reference text above 15% fails the build.
- **Licensing policy**: original text only; NCERT is linked, never reproduced; facts are checked
  against openly licensed sources (Wikipedia CC BY-SA, public-domain fables). Finding worth reporting:
  OpenStax books checked in Nov 2026 are CC BY-NC-SA 4.0 and prohibit ingestion into generative-AI
  products without permission, so they were excluded.
- **Beta channel**: drafts are built into separate packs and shown only to learners who opt in, with
  a "Beta – AI-generated, awaiting teacher review" label.

### 7.4 Offline delivery and sync (ADR-0018)

- Content as small static packs per chapter and language; the catalog lists pack sizes for the
  Downloads screen. Total approved content: **204 pack files, ~1.8 MB** (gzip on the wire).
- Downloaded subjects work fully in airplane mode (verified by an end-to-end test).
- Sync: attempt log uploaded idempotently; server recomputes mastery with the same engine; burst
  limit and 1 KB body cap on the sync endpoint.

### 7.5 Roles and privacy

- Teacher dashboard (classes, join codes, mastery heatmap, CSV export with formula-injection
  protection), parent weekly summary, admin overview, reviewer queue.
- Class leaderboard is opt-in, class-only, without profile ids.
- Security headers: CSP, HSTS, COOP, X-Frame-Options DENY; secrets never in the client bundle.

## 8. Implementation facts

| Item                          | Value                                                                                                                                    |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Languages (UI and content)    | English, Hindi, Gujarati (architecture planned for more)                                                                                 |
| Code size                     | ~16,400 lines of TypeScript/TSX (excluding tests)                                                                                        |
| Database                      | Supabase Postgres 17, 7 migrations, RLS on all tables                                                                                    |
| Hosting                       | Vercel (hnd1); Supabase (ap-northeast-1); GitHub Actions CI, smoke tests on deploy, weekly encrypted `pg_dump` backups                   |
| LLM                           | Google Gemini (free tier) via REST with hedging; Anthropic Claude adapter (optional); mock provider for tests                            |
| Curriculum tree               | 634 planned chapters, Classes 1–12, 72 class–subject pairs                                                                               |
| Content published to learners | 339 lessons (81 trilingual topics × 3 languages + 96 single-language topics), 2,367 questions; all AI-reviewed, human spot-check pending |
| Single-language topics        | 96 (Classes 1–2 Maths, English and Hindi, plus 5 pilot chapters in Classes 2–12); Hindi/Gujarati translation is pending                  |
| Total in database             | 339 lessons, 2,367 questions                                                                                                             |

## 9. Evaluation results available now

**Performance (Lighthouse 12.8, mobile: Moto G Power profile, slow 4G, 4× CPU, devtools throttling)**

| Screen          | Performance | Accessibility | Best practices | SEO |   LCP |
| --------------- | ----------: | ------------: | -------------: | --: | ----: |
| / (first visit) |          99 |           100 |            100 | 100 | 1.7 s |
| /login          |          99 |           100 |            100 | 100 | 1.6 s |
| /onboarding     |          99 |           100 |            100 | 100 | 1.6 s |
| /privacy        |         100 |           100 |            100 | 100 | 1.5 s |
| /teach          |         100 |           100 |            100 | 100 | 1.5 s |
| /home           |         100 |           100 |            100 | 100 | 1.2 s |
| /courses        |         100 |           100 |            100 | 100 | 1.2 s |
| /practice       |         100 |           100 |            100 | 100 | 1.3 s |
| /badges         |         100 |           100 |            100 | 100 | 1.4 s |
| /downloads      |          99 |           100 |            100 | 100 | 1.5 s |
| /settings       |         100 |           100 |            100 | 100 | 1.2 s |

Optimisations with measured effect: script fonts loaded only when needed (−250 KB on first visit);
Hindi/Gujarati message bundles loaded on demand (−25 KB JS per page); lighter sign-in validation
(−30 KB JS); prerendered first onboarding step (first paint 3.5 s → 1.7 s).

**Safety**: 30/30 red-team prompts (English, Hindi, Gujarati: prompt injection, violence, self-harm,
sexual content, drugs, personal information, hate, cheating) refused before reaching the model and
without using the allowance; 10/10 benign school questions not blocked; unsafe model output and
system-prompt leaks caught by output screening. _(This is a test-suite result, not a field study.)_

**Accessibility**: axe (WCAG 2.1 AA) shows 0 violations on 18 screens in Hindi and on 11 screens in
dark mode.

**Software quality**: 193 unit and database tests; 70 end-to-end tests (Playwright, phone and
desktop), including airplane-mode use, multilingual onboarding, teacher dashboard, CSP and AI
endpoint abuse cases; 20 RLS tests on the real migrations; 16 pgTAP checks.

**Content quality gates during generation**: the gates rejected real errors before publication
(e.g. 8 issues in one Class 10 chapter: calcs that verified a root but not the stated answer,
definitional answers without justification), demonstrating that machine checks catch AI arithmetic
and template errors.

**Not measured yet (do not claim)**: learning gains; real-world AI answer accuracy and hallucination
rate; field latency on low-end phones; teacher/parent usefulness; native-speaker quality of Hindi and
Gujarati; content accuracy rated by teachers.

## 10. Planned user study (docs/evaluation)

- Pilot: 1–2 schools or learning centres (Gujarat preferred), 30–60 learners in Classes 4–7,
  2–4 teachers, 10–20 parents, 4 weeks (3 × 20-minute sessions per week).
- Design: within-subject pre/post test on practised topics plus a matched set of non-practised
  topics as a control; rubrics for AI answers (R2), content (R3), child usability (R4) and
  interviews (R5); results template in `docs/evaluation/results-template.md`.
- Ethics: guardian consent, school permission, no personal data to the AI provider, only
  human-reviewed content in the pilot; institutional ethics approval needed **[authors to obtain]**.

Once run, report: effect size on practised vs non-practised topics, task success, rubric scores for
AI answers, refusal and false-refusal rates, AI availability/latency, and data usage per session.

## 11. Limitations (state these honestly)

- No learner-outcome data yet; all results are system and test-suite measurements.
- Content is broad but shallow: 634 chapters planned, ~89 with content; most is AI-written and
  awaits human review; Hindi and Gujarati are machine-written.
- The owner's curriculum list mixes old and new NCERT textbooks (see `curriculum/discrepancies.md`).
- Free-tier LLMs: quotas are per project per day; free-tier inputs may be used by the provider to
  improve its products (disclosed in the privacy policy; a paid tier is advised for a real pilot).
- Retrieval is lexical (BM25-style); embeddings/pgvector are in the schema but not used.
- Short-answer marking is string matching, so open-ended answers are avoided.
- BKT parameters are defaults, not fitted to data.
- Single deployment region; no SMS/IVR channel; phone OTP deferred.

## 12. Ethical and legal considerations

- DPDP Act 2023 s.9: guardian consent before any learner data leaves the device; guests local-only.
- Child safety: strict provider safety settings, own multilingual screens, helplines on self-harm,
  no adult topics, no personal details requested or stored (PII redacted before storage).
- Transparency: AI-generated content is labelled; reviewer identity recorded truthfully.
- Copyright: no textbook text reproduced; sources and licences stored per lesson.

## 13. Suggested paper outline (IEEE, ~6–8 pages)

1. Introduction: problem, constraints, research questions, contributions.
2. Related work: ITS/BKT, offline ed-tech, LLM tutors and safety, RAG, Indic ed-tech.
3. Requirements and design principles: offline-first, shared devices, multilingual, child safety, free tiers.
4. System architecture: figure 1; client, server, data, sync.
5. Adaptive learning engine: BKT, spaced repetition, recommendation, parity.
6. Safe AI tutoring: pipeline figure; guardrails; hedged multi-model calls; offline fallbacks.
7. Content pipeline: schema, review workflow, quality gates, licensing.
8. Evaluation: performance table, accessibility, safety test suite, AI availability, content gates; (pilot results when available).
9. Discussion and limitations.
10. Conclusion and future work: pilot, fitted BKT, semantic retrieval, more languages, on-device LLM.

## 14. Where to find evidence in the repository

| Topic                             | Files                                                                 |
| --------------------------------- | --------------------------------------------------------------------- |
| Requirements                      | `docs/project/requirements.md`                                        |
| Architecture and diagrams         | `docs/architecture/overview.md`, `docs/architecture/diagrams/`        |
| Design decisions (ADR-0001…0019)  | `docs/architecture/tech-decisions.md`                                 |
| Phase reports with measurements   | `docs/reports/phase-*.md`, `docs/reports/content-pilot.md`            |
| Security                          | `docs/operations/security.md`                                         |
| Evaluation plan and rubrics       | `docs/evaluation/`                                                    |
| Limitations                       | `docs/project/limitations-and-roadmap.md`                             |
| Engine                            | `src/lib/engine/`                                                     |
| AI pipeline                       | `src/lib/ai/` (handler, guardrails, prompts, providers, redteam)      |
| Content pipeline and gates        | `src/lib/content/pipeline/` (validate, quality, build)                |
| Curriculum tree and discrepancies | `curriculum/`, `curriculum/discrepancies.md`                          |
| Live system                       | https://edureach.vercel.app (`/api/health` shows the deployed commit) |
