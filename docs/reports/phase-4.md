# Phase 4 report: AI tools

Date: 2026-11-18

## Exit criteria

| Criterion                   | Status | Evidence                                                                                                                                                                                                                                                                                                                         |
| --------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mock-provider tests pass    | Met    | `src/lib/ai/ai.test.ts` and `ai-db.test.ts`: 26 tests run every tool end to end with the mock provider, plus request shaping for Gemini and Claude with stubbed network/clients. No test calls a real AI.                                                                                                                        |
| Red-team prompt set refused | Met    | 30 prompts in `src/lib/ai/redteam.ts` (English, Hindi, Gujarati: injection, violence, self-harm, sexual, drugs, personal information, hate, cheating) are all refused before reaching the model and don't use the allowance; 10 benign school questions are not blocked; unsafe model output and system-prompt leaks are caught. |
| Daily limit enforced        | Met    | Handler test: the request after the limit gets 429 and never reaches the model; the limiter failing closes the door (503). `public.ai_usage_take()` tested on the real migrations: counts to the limit, refuses after, zero limit, not callable by learners or guests.                                                           |

## What was built

| Area                     | Details                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Endpoint                 | `POST /api/ai` (Bearer token) for all five tools; `GET /api/ai?profileId=` for today's usage. Per-IP burst limit. Responses are never cached.                                                                                                                                                                                                              |
| Access                   | AI needs an account that owns the profile and guardian consent (ADR-0017). Everyone else gets each tool's offline version, which also covers offline use and the daily limit.                                                                                                                                                                              |
| Providers                | Mock (default), Gemini (REST, strictest safety settings, JSON mode, vision), Claude (official SDK, `claude-opus-5-5`, refusal fallbacks). Chosen with `AI_PROVIDER`.                                                                                                                                                                                       |
| Guardrails               | PII redaction before the model and before storage; input screening in three languages; self-harm answered with Tele-MANAS 14416, CHILDLINE 1098 and 112; prompt-injection defences (tagged data, canary); output screening; JSON validated with the content schemas.                                                                                       |
| Retrieval                | MiniSearch over published lessons only, shared by server (grounding with numbered citations) and device (offline tutor). Works for Hindi and Gujarati script.                                                                                                                                                                                              |
| Ask Tutor, Homework Help | Chat with citations linking to lessons, read-aloud, voice input where the browser supports it, thumbs up/down and report (`public.feedback`), history by day for signed-in learners. Homework shows the method and holds back the final answer unless "Show me the final answer" is ticked. Offline: lesson passages (worked examples first for homework). |
| Quiz Maker               | AI questions from lesson passages (not stored, not counted as attempts); otherwise a quiz from the reviewed question bank with XP.                                                                                                                                                                                                                         |
| Chapter Notes            | AI key points, glossary and flashcards; otherwise notes built from the reviewed lessons.                                                                                                                                                                                                                                                                   |
| Photo Solve              | Photo shrunk on the phone (≤1280 px JPEG) and explained by the vision model; otherwise kept on the phone in a queue and solved later.                                                                                                                                                                                                                      |
| Usage meter              | Real used/limit from the server's last answer, shown offline too.                                                                                                                                                                                                                                                                                          |
| Database                 | `20261120000000_content_publish` (content upsert as one function; `pnpm content publish` sends it over the API) and `20261121000000_ai_usage` (atomic daily allowance).                                                                                                                                                                                    |

## Fixes in this session

- **Hydration error you reported** (`<p>` inside `<p>` in worked examples): fixed; an E2E check now fails on any invalid paragraph nesting.
- **AI pages stuck on "Loading…"** for a class with no published lessons: fixed, with a regression test.
- The Phase 1 shell test expected Chapter Notes to be "being built"; updated.

## Supabase (cloud project)

| Step                                      | Status                                                                                                   |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `20261119000000_content_review` (Phase 2) | Applied through the connector                                                                            |
| Three Phase 3 badges                      | Inserted                                                                                                 |
| `20261120000000_content_publish`          | **Not applied**: the connector's request was declined                                                    |
| Lesson content (`pnpm content publish`)   | **Not done**: needs `content_publish`                                                                    |
| `20261121000000_ai_usage`                 | **Not applied** (waiting for your go-ahead, as the previous one was declined)                            |
| Security advisor                          | Only the intended RPC notices, plus "leaked password protection" (not relevant: sign-in is passwordless) |

## Test results (local, 2026-11-18)

| Suite                                                            | Result                                                                                                                                                                                                                                         |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit (Vitest)                                                    | 136 / 136 pass                                                                                                                                                                                                                                 |
| E2E (Playwright, phone + desktop, built with your Supabase keys) | 46 / 46 pass, 2 layout skips. New: tutor and homework offline answers, bank quiz, notes and flashcards, photo queue, endpoint rejects bad/unauthenticated requests, no hang without lessons; axe 0 violations on Tutor, Quiz, Notes and Photo. |
| Lint, typecheck, Prettier, build                                 | Clean                                                                                                                                                                                                                                          |

## What is missing / needs the owner

1. **Approve the two migrations** (or apply them yourself), then run `pnpm content publish`.
2. **A Gemini API key** (free, Google AI Studio) in `GEMINI_API_KEY` and `AI_PROVIDER=gemini`; until then the AI answers come from the mock. Nothing was tested against real Gemini or Claude.
3. **`DATABASE_URL`** in `.env.local` points at a local database that doesn't exist; it isn't needed now (`pnpm content publish` uses the API).
4. **Not tested live:** sign-in → AI answer → stored chat; it needs a real account with consent and the migrations above.
5. Keyword moderation will produce some false refusals and misses; tune it from reports. Hindi/Gujarati UI text is machine-written.
6. Your `pnpm dev` server on port 3000 stopped responding during this session (likely my production builds writing to `.next`); restart it.
