# Technology decisions (ADR log)

Status key: **Accepted** = within the brief, no cost or licensing impact. **Proposed** = needs the owner's approval under the working rule "ask before major decisions on cost, licensing or technology".

Restart note (2026-11-18): these decisions carry over from the first build (archived at tag `archive/2026-11-17-notebook`), where 0013 and 0014 were validated in practice. ADR-0015 is new.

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
  Spec: `docs/06-design-system.md`; mockup: `docs/design/`.
