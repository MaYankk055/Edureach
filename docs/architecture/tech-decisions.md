# Technology decisions (ADR log)

Status key: **Accepted** = within the brief, no cost or licensing impact. **Proposed** = needs the owner's approval under the working rule "ask before major decisions on cost, licensing or technology".

Restart note (2026-11-18): these decisions carry over from the first build (archived on branch `archive/notebook-v1`), where 0013 and 0014 were validated in practice. ADR-0015 is new.

| #    | Decision                                                                                                                  | Status                              |
| ---- | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| 0001 | Next.js 16 App Router monolith (UI + API); Python only for the batch content pipeline                                     | Accepted                            |
| 0002 | pnpm, Node 22 LTS, TypeScript strict                                                                                      | Accepted                            |
| 0003 | Supabase (Postgres, Auth, Storage, pgvector) with SQL migrations as source of truth; Drizzle ORM for typed server queries | Accepted                            |
| 0004 | PWA via Serwist (`@serwist/turbopack`), Dexie for IndexedDB, MiniSearch for the offline BM25 index                        | Accepted                            |
| 0005 | LLM provider adapter; Gemini free tier as default, Claude optional                                                        | Accepted (owner, 2026-11-17)        |
| 0006 | Adaptive engine: BKT per concept + SM-2-lite spaced repetition, as a pure TS shared module                                | Accepted                            |
| 0007 | Embeddings: Gemini embedding model (free tier) + Postgres FTS hybrid                                                      | Accepted (owner, 2026-11-17)        |
| 0008 | i18n via next-intl, client-side, locale from the active profile (no URL prefix, no cookie)                                | Accepted                            |
| 0009 | Content licensing: original lessons aligned to NCERT outcomes + link-out; redistribute only open-licensed text            | Accepted (owner, 2026-11-17)        |
| 0010 | Sync: client UUIDv7 ids, append-only attempts, LWW settings, idempotent batch endpoint                                    | Accepted                            |
| 0011 | Rate limiting with Upstash Redis (`@upstash/ratelimit`)                                                                   | Accepted                            |
| 0012 | Auth: Google + Email OTP + guest; Phone OTP deferred                                                                      | Accepted (owner, 2026-11-17)        |
| 0013 | Static app shell; session in the browser; API auth by Bearer token                                                        | Accepted (validated in first build) |
| 0014 | Profile PIN and guardian consent model                                                                                    | Accepted (validated in first build) |
| 0015 | Brand and layout: original "EduReach" identity, reference-style shell, self-hosted Baloo 2 + Noto Sans                    | Proposed (owner to approve mockup)  |
| 0016 | Content: chapter JSON in git, TypeScript pipeline, static packs for learners, review recorded per concept and language    | Accepted (Phase 2, 2026-11-18)      |
| 0017 | AI tools: account + consent required, shared MiniSearch retrieval, Postgres daily allowance, layered guardrails           | Accepted (Phase 4, 2026-11-18)      |
| 0018 | Offline: JSON packs per chapter in Cache Storage, cache-first by version, direct idempotent sync under RLS                | Accepted (Phase 5, 2026-11-19)      |
| 0019 | Roles: adult screens outside the learner shell, SECURITY DEFINER aggregate RPCs, opt-in Class Board, client-side CSV      | Accepted (Phase 6, 2026-11-19)      |

---

## ADR-0001 — Next.js monolith, Python pipeline

**Context.** The brief allows Route Handlers or a separate FastAPI service.
**Decision.** Keep all runtime APIs, including the AI proxy and RAG queries, in Next.js Route Handlers. RAG retrieval is a single SQL query (pgvector + full-text search), so it doesn't need Python at request time. Python is used only for the offline content pipeline (PDF parsing, chunking, batch embedding), where its libraries are stronger.
**Consequences.** One deployable on Vercel and one language at runtime. If heavy ML inference is ever needed at request time, a FastAPI service can be added behind the same adapter interface.

## ADR-0002 — Tooling

pnpm (fast, strict), Node 22 LTS (`.nvmrc`), TypeScript `strict`, ESLint (next config), Prettier, Vitest, Playwright, Conventional Commits enforced by commitlint in CI.

## ADR-0003 — Supabase + Drizzle

**Decision.** Schema and RLS policies live in `supabase/migrations/*.sql`, the canonical source since RLS is SQL anyway. Drizzle mirrors the schema for typed server-side queries; the browser uses `supabase-js` with generated types, so RLS applies.
**Why not Prisma.** It has a heavier runtime and cold start on serverless, and its RLS story is weaker. Drizzle is closer to SQL.
**Function exposure (2026-11-18).** RLS helper functions live in a `private` schema that PostgREST does not expose; only the intended RPCs (`create_profile_with_consent`, `grant_consent`, `revoke_consent`, `join_class`, `class_roster`) are callable through `/rest/v1/rpc`, and each checks ownership itself. pgvector lives in the `extensions` schema. This follows the Supabase security advisor.
**Note.** The Supabase Free tier pauses projects after about a week of inactivity, so the demo needs a keep-alive cron or a manual resume before presentations.

## ADR-0004 — Offline stack

- **Serwist** is the maintained successor to `next-pwa`. Next.js 16 builds with Turbopack by default, so we use `@serwist/turbopack`.
- **Dexie** for IndexedDB, as the brief specifies.
- **MiniSearch** (about 7 kB gzipped) gives a BM25-style offline index per pack. It is built at publish time and shipped inside the pack, so low-end phones never have to compute it.
- Packs are versioned zip/JSON bundles in Supabase Storage behind the Cloudflare CDN, with `sha256` integrity, downloaded in chunks with HTTP Range so they can resume.
- On-device LLM (WebLLM/Transformers.js) is an experimental flag only. Typical target phones (2–3 GB RAM) cannot run it reliably.

## ADR-0005 — LLM provider (Accepted)

**Owner decision (2026-11-17):** free options only.
**Decision.** A `LLMProvider` interface (`chat()`, `stream()`, `vision()`, `embed()`) with three implementations:

- `mock` (default in dev and CI): deterministic, zero cost.
- `gemini` (default for the demo): Google Gemini API free tier. It covers text, image input (Photo Solution) and embeddings with one key. Default models are a Flash-Lite model for text and a Flash model for vision, set in env so they can change without code edits.
- `anthropic` (optional): kept as an adapter, off by default because the Claude API has no free tier.

**Consequences and caveats.**

- Free-tier quotas are **per Google Cloud project per day**, so a class of 30 students can exhaust them. The per-profile daily cap (default 30, can be lowered) and the automatic offline fallback on HTTP 429 are therefore required, not optional.
- Google's terms say free-tier inputs may be used to improve its products. Because users are children, every prompt is PII-redacted, no names or ids are sent, and the Privacy Policy discloses this. A real pilot with schools should move to a paid tier with no training on inputs, which is a config change only.
- Provider-side safety settings are set to block at the strictest level for the 1–8 grade bands, plus our own input/output moderation.

## ADR-0006 — Adaptive engine

**Decision.** Standard 4-parameter BKT per concept (p_init, p_transit, p_slip, p_guess), with per-concept defaults in the DB, plus SM-2-lite intervals for revision. The next-best lesson is the lowest-mastery concept whose prerequisites all have p_known ≥ 0.8; ties are broken by curriculum order.
**Why BKT over Elo.** It is interpretable for teachers ("70 % likely mastered"), works per concept with few attempts, and is well studied. Elo is kept for question difficulty calibration in Phase 7 if data allows.
**Shared code.** The engine runs on the device (offline) and on the server (authoritative recompute after sync), so it must stay pure and deterministic.

**Amended in Phase 3 (2026-11-18), as built in `src/lib/engine/`:**

- **Recommendation order** changed from "lowest mastery whose prerequisites reach 0.8": due reviews first (most overdue first), then weak areas (3 or more scored answers and P(known) < 0.5, lowest first), then the next lesson **in curriculum order**, at most one per subject. A prerequisite counts as met when its lesson check is finished or P(known) ≥ 0.6, unless practice has since marked it weak. Reason: with 0.8, a child who just finished a lesson (2 of 3 right gives about 0.7) would be held back; curriculum order matches the textbook the child is following.
- **Retries** after a hint are not scored: a second answer to the same question within 10 minutes of the last scored one is ignored, so hints don't inflate mastery.
- **Mastery** is P(known) ≥ 0.95 (three right answers from the default prior). It is never stored on the device; it is recomputed from the attempt log, which is deduplicated by attempt id and sorted by time, then id.
- **Spaced repetition** starts when a concept is first mastered: gaps of 1, 3, 8, 20 … days (×2.5, at most 60); a wrong answer at any time resets the gap to 1 day.
- **Practice difficulty** targets 0.2 + 0.6 × P(known), and skips questions answered right in the last 24 hours when there is another choice. Placement uses one middle-difficulty lesson-check question per concept, one try each, recorded as ordinary attempts.
- **Streaks** use the calendar day in India (Asia/Kolkata), whatever the device's time zone.
- **Parity.** `public.concepts.bkt_*` columns are `real`; the server rounds them to 4 places (`bktParamsFromRow`) so its results match the device exactly. A test runs the same log through IndexedDB and Postgres and compares.
- **Not yet:** periodic re-assessment beyond spaced reviews (FR-ADAPT-4 second half), and the server job that recomputes `public.mastery` after sync (it arrives with the sync endpoint in Phase 5; the mapping functions are ready).

## ADR-0007 — Embeddings (Accepted)

**Decision.** Gemini embedding model (free tier, multilingual) for content chunks (batch, in the pipeline) and for queries (server side). Retrieval is hybrid: pgvector cosine + Postgres full-text rank, fused with reciprocal rank fusion. If embeddings are unavailable (quota, outage), it falls back to FTS only. Offline always uses the BM25 index shipped in the pack.
**Vector dimension** is fixed at migration time; the chosen output dimensionality is recorded in `supabase/migrations` and re-embedding is a pipeline command.

## ADR-0008 — i18n

next-intl's `NextIntlClientProvider`, with the locale taken from the active profile (or the device choice before a profile exists). No `/hi/...` URL prefix and no cookie: every page is one static file the service worker can precache, and siblings with different languages can share a phone. All three catalogues are bundled (a few KB each). Phase 2+ languages will be lazy-loaded. Messages live in `src/messages/{en,hi,gu}.json`, and a CI check fails on missing keys. Fonts: see ADR-0015.

## ADR-0009 — Content licensing (Accepted)

- **Redistribute in packs:** CC BY / CC BY-SA (OpenStax, CK-12 where the licence allows, Wikibooks/Wikipedia), public domain (Gutenberg), PhET (CC BY 4.0) via link or embed.
- **NCERT/DIKSHA/ePathshala:** NCERT textbooks are free to read, but bulk redistribution terms are not clearly an open licence. Default: original lessons written to NCERT learning outcomes, citing the NCERT chapter as the reference, with link-out to the official PDF and no copied text. DIKSHA content is used only where an item carries an explicit CC licence.
- **Khan Academy:** link-out only (its terms restrict redistribution).
- Every item stores `source_id`, licence and attribution, and AI rewrites are `pending_review`.
  **Owner decision (2026-11-17):** original lessons + link-out, as above.

## ADR-0010 — Sync rules

Client-generated UUIDv7 ids. Attempts, xp_events and feedback are append-only (`ON CONFLICT DO NOTHING`). Profile settings are last-write-wins by `settings_updated_at`. Mastery is never synced from the client: the server recomputes it from attempts, and the client then pulls the result. Batch size ≤ 100 ops, with exponential backoff.

## ADR-0011 — Rate limiting

`@upstash/ratelimit` sliding window per profile per day for AI calls (default 30), plus a per-IP burst limit on all `/api/*`. Limits are configurable via feature flags in the admin UI.

## ADR-0012 — Auth methods (Accepted)

**Owner decision (2026-11-17):** free options only. Google OAuth and Supabase Email OTP (both free), plus guest mode. Phone OTP requires a paid SMS gateway, so it is deferred; the login screen is built so a Phone tab can be added behind a feature flag.
**Caveat.** Supabase's built-in email sender has a low hourly limit meant for testing. For the demo, a free-tier SMTP provider (e.g. Brevo or Resend free plans) is configured in Supabase Auth settings; this is free but needs an account (Phase 8).

## ADR-0013 — Static app shell, client session, Bearer API auth

**Context.** Offline-first needs every screen to open from the service-worker cache, and Next.js server-side cookie auth makes pages dynamic.
**Decision.** All pages are statically prerendered. User state lives on the device (Dexie + Zustand). supabase-js keeps the session in localStorage and uses PKCE for Google. API routes (Phase 4+) receive `Authorization: Bearer <access token>` and verify it server-side. Browsers never attach that header automatically, which removes the CSRF vector of cookie sessions. `cacheComponents` is off because it conflicts with the Serwist route's segment config and adds nothing for a static shell.
**Trade-off.** Tokens in localStorage are readable by XSS, so a strict CSP (Phase 7) and no third-party scripts are mandatory.

## ADR-0014 — Profile PINs and guardian consent

- **PIN.** 4 digits, PBKDF2-SHA256 (100k iterations) with a random salt, stored only in IndexedDB. 5 wrong tries lock for 30 s. "Forgot PIN" is a grown-up multiplication check that removes the PIN. It separates siblings; it is not account security.
- **Consent.** Profiles are local-only until a signed-in account holder ticks "I am the parent or guardian, 18 or older" and agrees. `create_profile_with_consent()` then writes the profile and the consent record atomically. RLS (`can_write_learner_data`) blocks any learner-data write for a profile without granted consent.
- **Known gap.** Self-declaration by a verified-email account is weaker than the "verifiable consent" the DPDP Rules describe (verifying that the guardian is an identifiable adult). For a real school pilot, add teacher-witnessed consent (`method = in_person_teacher`, already in the schema) or a DigiLocker-based age check.

## ADR-0015 — Brand and layout (Accepted)

**Context.** The owner chose a new brand with a layout similar to the reference screenshots (PadhoAI), without copying its logo, name, colours, illustrations or wording.
**Decision.**

- **Identity.** Name "EduReach AI"; original mark (open book with a dotted path rising to a sun) in `public/brand/logo-mark.svg`. Professional palette (owner request, 2026-11-18): primary blue `#2251CC` on slate neutrals, with teal `#0F766E`, amber `#F5A524`, green `#15703A` and red `#B42318` only for meaning. The reference uses orange and purple; we use neither.
- **Layout.** Desktop: sidebar + history column + centred landing with selectors and quick-action cards (as in the reference). Phone: drawer + bottom tab bar (our addition for low-literacy users). Always-visible online/offline pill. Usage meter without upgrade prompts.
- **Type.** Baloo 2 (Latin + Devanagari) and Baloo Bhai 2 (Gujarati) for headings; Noto Sans family for body; Atkinson Hyperlegible as the easy-read option. All SIL OFL, self-hosted via `@fontsource`, so no requests to Google Fonts (privacy and offline).
- **Wording.** Our own copy ("Namaste! Ready to learn?", "Start without an account"); no "topper" or competitive language.
  **Consequences.** Two display families add about 60–90 KB of woff2 per script; only the active script's files are loaded (unicode-range). Colour pairs are checked for WCAG AA in Phase 1 with an automated contrast test.
  Spec: `docs/design/design-system.md`; mockup: `docs/design/`.

## ADR-0016 — Content pipeline, delivery and review (Phase 2)

**Context.** Learners must be able to read lessons as guests, without Supabase keys and offline (ADR-0013). Every lesson is AI-written or machine-translated for now, and the schema already refuses to insert such rows as published. The paused start of Phase 2 fetched lessons from Supabase and mirrored them into IndexedDB, which fails for guests and in CI.
**Decision.**

- **Source of truth.** One JSON file per chapter in `content/chapters/`, validated by Zod schemas shared with the app (`src/lib/content/schemas.ts`). Sources and licences live in `content/sources.json`; the Class 1–12 subject tree in `content/curriculum.json`.
- **Pipeline in TypeScript.** `pnpm content validate | build | status | approve | reject | pull-reviews | coverage` (`scripts/content/cli.ts`, bundled by esbuild). It shares types with the app, so there is one schema. Python stays reserved for PDF ingestion and batch embedding when those are needed (ADR-0001), not for the Phase 2 stages.
- **Delivery.** `build` writes static packs to `public/content/` (a catalog plus one JSON per chapter and language, published concepts only) and `supabase/content/content.sql` (an idempotent upsert of everything, with deterministic UUIDv5 ids). The app reads the packs from its own origin; the service worker caches them (network first). Supabase holds the same rows for the review queue, attempts, RAG chunks and coverage. Phase 5 adds explicit pack downloads on top of the same files.
- **Review.** The reviewed unit is one concept in one language: the lesson and its questions. A decision is stored in the chapter file with the reviewer, the date and a hash of the reviewed text, so any later edit puts it back into review. Reviewers decide either with `pnpm content approve/reject` or in the app (`/review`, `review_decide()` RPC), and `pnpm content pull-reviews` copies in-app decisions into the files. AI-written rows are always inserted as `pending_review` and promoted afterwards, so the insert guard still holds.
- **Coverage.** `content_coverage()` returns counts only (no text), so anyone may call it. `pnpm content coverage` loads the real migrations and content SQL into PGlite and writes `docs/content/coverage.md`.

**Consequences.** Content changes go through git review, and builds fail on invalid content. Publishing needs a build and deploy. Unreviewed preview packs exist only locally (`build --preview`) and every normal build deletes them.

## ADR-0017 — AI tools (Phase 4)

**Context.** The AI tools send a child's words to a third-party model. ADR-0014 says no learner data leaves the device before guardian consent, and the free Gemini tier may use inputs to improve its products (risk register). Upstash is not provisioned, and embeddings are off (`EMBEDDINGS_PROVIDER=none`).
**Decision.**

- **Who can use AI.** A signed-in account that owns the profile, with consent granted. Guests and learners without consent get each tool's offline version: lesson search for Tutor and Homework, the question bank for Quiz Maker, notes built from lessons for Chapter Notes, and a photo queue for Photo Solve. The same offline versions are used offline and after the daily limit.
- **Endpoint.** `POST /api/ai` (Bearer token, ADR-0013). The handler (`src/lib/ai/handler.ts`) takes its dependencies as parameters: auth, limiter, provider, retriever, chat store. Order: validate → authorise → screen input → take from the allowance → redact PII → retrieve → call model → screen output → validate JSON → store redacted.
- **Guardrails.** Provider safety settings at their strictest, plus our own: PII redaction (phone, email, Aadhaar-like numbers, links, "my name is …") before the model sees or we store anything; input screening in English, Hindi and Gujarati for self-harm (answered with Tele-MANAS 14416, CHILDLINE 1098 and 112), sexual content, violence, drugs, hate, personal-information requests, prompt injection and exam cheating; learner text and lesson passages wrapped in tags and declared data; a canary in the system prompt; output screening. Our refusals don't use the allowance and never reach the model. A red-team set (`src/lib/ai/redteam.ts`) and a benign set guard against regressions both ways.
- **Retrieval.** MiniSearch (BM25-style, ADR-0004) over published packs, on the server for grounding and on the device for the offline tutor, so both cite the same passages. This supersedes ADR-0007's pgvector + FTS hybrid for now; `content_chunks` is filled and ready if embeddings are switched on later.
- **Daily allowance (amends ADR-0011).** `public.ai_usage_take()` counts atomically per learner and Indian calendar day in Postgres; Upstash is not needed. If the limiter fails, the request is refused (fail closed). A per-IP burst limit runs in memory per server instance. `AI_LIMITER=memory` is for local development only.
- **Providers (ADR-0005).** Mock (default; deterministic, used by tests), Gemini over REST, Claude through the official SDK (default model `claude-opus-5-5`, effort `low`, server-side refusal fallbacks).
- **AI quiz questions** are not stored and their answers are not recorded as attempts (they are not in the reviewed question bank).

**Consequences.** Children without an adult's account still get useful, reviewed help offline. All AI behaviour is testable without network access. Moderation by keyword lists is conservative and will need tuning from reports (`public.feedback`).

## ADR-0018 — Offline packs and sync (Phase 5; amends ADR-0004 and ADR-0010)

**Context.** ADR-0004 planned zipped packs in Supabase Storage with HTTP Range resume; ADR-0010 planned a batch sync endpoint with a server-side ledger. The content pipeline (ADR-0016) already produces one small JSON file per chapter and language on the app's own origin.
**Decision.**

- **Packs** are those chapter files. The Downloads screen saves a subject (all its chapters in one language) into Cache Storage; resuming is per chapter (a download continues where it stopped). No zip, no Range requests, no second storage system. Sizes come from the catalog (`packBytes`).
- **Service worker.** The catalog is network-first; chapter packs are cache-first and never expire, because their URL carries the content version (`?v=`), so a URL's content never changes. Packs are excluded from precaching, so a phone downloads only what the learner chooses (or opens). Precached pages ignore query strings (`/lesson?c=…` opens offline).
- **Updates.** After a content update, saved subjects are re-downloaded in the background when online, unless data saver is on (then the Downloads screen shows Update). Old versions of those chapters are deleted.
- **Sync.** Attempts and XP events are inserted directly through supabase-js under the learner's session with `ON CONFLICT DO NOTHING` on the client UUIDv7 id, so RLS enforces consent and a resend never duplicates. An attempt whose question the server doesn't have yet is deferred and retried once per app start. Mastery is never sent: `POST /api/sync/mastery` recomputes it on the server with the shared engine. Settings are last-write-wins. Badges and lesson progress stay on the device for now. The `sync_queue` table is not used.

**Consequences.** One delivery path for browsing and offline use; tested end to end in airplane mode. Packs are uncompressed JSON (served gzipped over HTTP; about 15 KB per chapter and language today).

## ADR-0019 — Roles: teacher, parent, admin screens (Phase 6)

**Context.** FR-ROLE asks for a teacher dashboard with join codes, mastery heatmap, weak concepts, assignments and CSV export; a parent summary viewable offline; reviewer and admin tools; and an opt-in class-only leaderboard. The schema from Phase 1 already had classes, members and RLS helpers.
**Decision.**

- **Adult screens** (`/teach`, `/teach/class`, `/family`, `/admin`, and `/review` from Phase 2) live outside the learner shell, so an adult needs no learner profile or PIN. A "For grown-ups" section appears in the menu by account role.
- **Reads go through RLS or narrow RPCs.** Teachers read mastery and attempts of their own members through the existing policies; everything that aggregates other tables (activity, XP, assignment progress, the Class Board, a learner's week, admin totals) is a `SECURITY DEFINER` function that checks the caller first and returns only aggregates. Teachers never get `profiles`, `xp_events` or `consents` rows. Only learners with guardian consent can join a class (unchanged from Phase 1).
- **Class Board** returns nickname, picture and XP this week of members who opted in, never profile ids; visible to the class and its teacher only. Off by default.
- **Parent summary** is computed on the phone from the local log (works offline, includes unsaved answers) and, when online, from `learner_week()`; the larger of the two is shown and the server copy is cached on the phone.
- **CSV export** is generated in the browser from what the dashboard already loaded (UTF-8 BOM for Excel, formula-injection safe). No export endpoint.
- **Role changes** stay admin-only (plus the one-time student → teacher/parent choice at onboarding) and every change is written to `audit_log` by a trigger.

**Consequences.** No new server code paths; all rules are in SQL and covered by PGlite and pgTAP tests. Aggregates are computed per request; fine for classes of tens of learners, to revisit if a school uses one class for hundreds.
