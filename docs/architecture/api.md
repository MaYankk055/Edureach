# API reference

EduReach has three HTTP endpoints of its own. Everything else is Supabase (PostgREST and Auth)
called directly from the browser with the user's session, where Row Level Security decides what
each user may read or write (see [security.md](../operations/security.md)).

All endpoints return JSON with `cache-control: no-store`. Authentication, where needed, is the
Supabase access token in `Authorization: Bearer <token>`; the browser never attaches it on its
own, so there is no CSRF exposure (ADR-0013).

## `POST /api/ai`

One AI request from a signed-in learner whose guardian has given consent.

**Request body** (max 1.6 MB; validated with `AiRequestSchema` in `src/lib/ai/handler.ts`):

| Field          | Type                                                                                  | Notes                                                 |
| -------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `tool`         | `"tutor" \| "homework" \| "quiz" \| "summary" \| "photo"`                             |                                                       |
| `profileId`    | UUID                                                                                  | must belong to the signed-in account and have consent |
| `chatId`       | UUID or null                                                                          | continue an earlier conversation                      |
| `lang`         | `"en" \| "hi" \| "gu"`                                                                | language of the answer                                |
| `messages`     | `{ role: "user" \| "assistant", content: string ≤ 2000 }[]`, 1–12                     | oldest first; the last must be the learner's          |
| `answerWanted` | boolean, default false                                                                | Homework: the learner asked for the final answer      |
| `image`        | `{ mediaType: "image/jpeg" \| "image/png" \| "image/webp", base64 ≤ 1.5 MB }` or null | Photo Solve                                           |

**Responses**

| Status    | Body                                                                     | When                                                                                                                                                                                             |
| --------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 200       | `{ kind: "answer", text, data?, citations[], chatId, messageId, usage }` | answered; `data` is the quiz (`{ questions[] }`) or notes object for those tools; `citations` are `{ n, conceptSlug, title, text }` lesson passages the answer is based on                       |
| 200       | `{ kind: "refusal", category, text }`                                    | our guardrails or the provider declined (off-topic, unsafe, personal data, self-harm: `text` is a kind reply, with helplines when relevant). Refusals by our own screens don't use the allowance |
| 400       | `{ kind: "error", error }`                                               | invalid JSON or body                                                                                                                                                                             |
| 401 / 403 | `{ kind: "error", error }`                                               | not signed in / not your profile or no consent                                                                                                                                                   |
| 413       | `{ kind: "error", error }`                                               | body over 1.6 MB                                                                                                                                                                                 |
| 429       | `{ kind: "error", error, usage? }`                                       | daily allowance used up (`usage`) or burst limit (20 a minute per client)                                                                                                                        |
| 502 / 503 | `{ kind: "error", error, usage? }`                                       | the AI provider didn't answer or AI is not configured                                                                                                                                            |

`usage` is `{ allowed, used, limit }` for today (calendar day in India).

## `GET /api/ai?profileId=<uuid>`

Today's AI usage for the usage meter: `{ used, limit }`. Same Bearer and ownership check.

## `POST /api/sync/mastery`

Recomputes a learner's mastery on the server from their synced answers (the device never sends
mastery itself; ADR-0010, ADR-0018).

- Body (max 1 KB): `{ "profileId": "<uuid>" }`. Bearer token required; same ownership and consent check.
- 200 `{ "updated": <number of concepts> }` · 400 invalid · 401/403 · 429 (10 a minute per client) · 500.

## `GET /api/health`

For uptime monitors and the post-deploy smoke test. No authentication.

- 200 `{ ok: true, database: "ok" | "not configured", ai: "<provider>", commit, region }`
- 503 `{ ok: false, database: "unreachable", … }`

## Database functions (Supabase RPC)

Called with `supabase.rpc(name, args)` under the user's session. Each checks the caller itself.

| Function                                                                   | Who                               | Returns                                                                                               |
| -------------------------------------------------------------------------- | --------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `create_profile_with_consent(...)`                                         | account holder                    | creates a learner with guardian consent                                                               |
| `grant_consent(p_profile, p_policy_version)` / `revoke_consent(p_profile)` | owning account                    |                                                                                                       |
| `join_class(p_code, p_profile)`                                            | owning account, consented learner | class id                                                                                              |
| `my_classes(p_profile)`                                                    | owning account                    | `class_id, name, teacher_name, joined_at`                                                             |
| `class_board(p_class, p_profile?)`                                         | class members and teacher         | opted-in members: `nickname, avatar, xp_7d, is_mine`                                                  |
| `learner_week(p_profile)`                                                  | owning account                    | last 7 days: `active_days, answered, correct, xp, lessons, concepts_mastered, mastered_ids, weak_ids` |
| `create_class(p_name, p_grade?)`                                           | teacher, admin                    | the new class with its join code                                                                      |
| `new_join_code(p_class)`                                                   | class teacher                     | new code                                                                                              |
| `class_roster(p_class)` / `class_progress(p_class)`                        | class teacher                     | learners and 7-day activity                                                                           |
| `assignment_progress(p_assignment)`                                        | class teacher                     | `profile_id, answered, correct, last_at`                                                              |
| `review_decide(p_queue, p_decision, p_notes)`                              | reviewer, admin                   | approves or rejects a lesson and its questions                                                        |
| `content_coverage()`                                                       | anyone                            | Grade × Subject × language coverage                                                                   |
| `admin_overview()`                                                         | admin                             | usage, AI, feedback and review totals (JSON)                                                          |
| `content_publish(p)`                                                       | service key only                  | used by `pnpm content publish`                                                                        |
| `ai_usage_take` / `ai_usage_peek`                                          | service key only                  | used by `/api/ai`                                                                                     |
