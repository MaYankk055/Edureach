# EduReach AI — Data model (ER)

Rendered: [er-diagram.svg](diagrams/er-diagram.svg). Covers every table in the brief's minimum list plus `consents`, `content_chunks`, `content_packs`, `feature_flags` and `audit_log`.

Conventions

- All PKs are `uuid` (UUIDv7, generated on the client for offline-created rows so syncing is idempotent).
- Every table has `created_at`; mutable tables also have `updated_at`.
- **Learner data hangs off `profiles`, not `users`.** One account (e.g. a parent's phone) can own several student profiles.
- Content tables have `status` (`draft | pending_review | published | rejected`), `lang`, and `source_id`.
- `users` mirrors `auth.users` (Supabase) 1:1 and holds the account role.
- **No PIN and no date of birth on the server.** Profile PINs are hashed (PBKDF2) on the device only. Every K–12 profile is treated as a minor, so no age is collected.
- A profile reaches the server only through `create_profile_with_consent()`, which writes the profile and the guardian consent record in one transaction.
- RLS: a learner row is visible when `profiles.account_id = auth.uid()`, or when the viewer is a teacher of a class the profile belongs to (read-only, limited columns via a view), or when the viewer is an admin.

```mermaid
erDiagram
  users ||--o{ profiles : owns
  users ||--o{ classes : teaches
  users ||--o{ consents : gives
  profiles ||--o{ consents : "covered by"
  classes ||--o{ class_members : has
  profiles ||--o{ class_members : joins
  classes ||--o{ assignments : sets

  boards ||--o{ subjects : offers
  grades ||--o{ subjects : has
  subjects ||--o{ chapters : contains
  chapters ||--o{ concepts : contains
  concepts ||--o{ concept_prerequisites : "requires"
  concepts ||--o{ lessons : "taught by"
  concepts ||--o{ questions : "assessed by"
  lessons ||--o{ content_chunks : "chunked into"
  chapters ||--o{ summaries : "summarised as"
  sources ||--o{ lessons : "attributed to"
  sources ||--o{ questions : "attributed to"
  lessons ||--o{ translations : "translated as"
  questions ||--o{ translations : "translated as"
  review_queue }o--|| users : "reviewed by"

  profiles ||--o{ attempts : makes
  questions ||--o{ attempts : "answered in"
  profiles ||--o{ mastery : has
  concepts ||--o{ mastery : "tracked for"
  profiles ||--o{ xp_events : earns
  profiles ||--o{ user_badges : earns
  badges ||--o{ user_badges : awarded
  profiles ||--o{ chats : starts
  chats ||--o{ messages : contains
  profiles ||--o{ downloads : has
  content_packs ||--o{ downloads : "downloaded as"
  profiles ||--o{ feedback : gives
  messages ||--o{ feedback : "rated by"
  profiles ||--o{ usage_limits : "limited by"
  users ||--o{ sync_queue : submits
  users ||--o{ audit_log : "acts in"

  users {
    uuid id PK "= auth.users.id"
    text role "student|parent|teacher|reviewer|admin"
    text display_name
    text phone_e164 "nullable"
    text email "nullable"
    text locale
    timestamptz deleted_at
  }
  profiles {
    uuid id PK
    uuid account_id FK
    text nickname
    text avatar
    smallint grade_level "0=Foundation,1..12"
    uuid board_id FK
    text lang
    text consent_status "pending|granted|revoked"
    jsonb settings "LWW: tts, font, contrast"
    boolean leaderboard_opt_in
    timestamptz settings_updated_at
  }
  consents {
    uuid id PK
    uuid profile_id FK
    uuid guardian_user_id FK
    text method "otp_verified|in_person_teacher"
    text policy_version
    timestamptz granted_at
    timestamptz revoked_at
  }
  classes {
    uuid id PK
    uuid teacher_id FK
    text name
    text join_code UK "e.g. EDU123"
    smallint grade_level
    uuid board_id FK
  }
  class_members {
    uuid class_id PK,FK
    uuid profile_id PK,FK
    timestamptz joined_at
  }
  assignments {
    uuid id PK
    uuid class_id FK
    text title
    text chapter_key
    uuid_array concept_ids
    date due_on
    uuid created_by FK
  }
  grades {
    smallint level PK "0..12"
    text band "foundation|1-3|4-5|6-8|9-10|11-12"
  }
  boards {
    uuid id PK
    text code UK "CBSE|GSEB|..."
    text name
  }
  subjects {
    uuid id PK
    uuid board_id FK
    smallint grade_level FK
    text code "maths|evs|science..."
    jsonb name_i18n
    smallint sort
  }
  chapters {
    uuid id PK
    uuid subject_id FK
    smallint number
    jsonb title_i18n
    text ncert_ref "e.g. NCERT Gr7 Sci Ch4"
  }
  concepts {
    uuid id PK
    uuid chapter_id FK
    text slug UK
    jsonb title_i18n
    real bkt_p_init
    real bkt_p_transit
    real bkt_p_slip
    real bkt_p_guess
  }
  concept_prerequisites {
    uuid concept_id PK,FK
    uuid prerequisite_id PK,FK
  }
  lessons {
    uuid id PK
    uuid concept_id FK
    text lang
    text status
    jsonb body "objectives, blocks, key_terms"
    int est_minutes
    uuid source_id FK
    text origin "authored|ai_generated|imported"
    boolean machine_translated
    int version
  }
  content_chunks {
    uuid id PK
    uuid lesson_id FK
    text lang
    text text
    tsvector fts
    vector embedding "dim per Q2"
    smallint grade_level
    text subject_code
  }
  questions {
    uuid id PK
    uuid concept_id FK
    text lang
    text type "mcq|fill|short"
    jsonb body "stem, options, answer, explanation"
    real difficulty
    text status
    text origin "authored|ai_generated|imported"
    uuid source_id FK
  }
  summaries {
    uuid id PK
    uuid chapter_id FK
    text lang
    jsonb body "key_points, glossary, flashcards"
    text status
  }
  sources {
    uuid id PK
    text title
    text url
    text licence "CC-BY-4.0|CC-BY-SA-4.0|GODL|link-only..."
    text attribution
    boolean redistributable
    date retrieved_on
  }
  translations {
    uuid id PK
    text entity_type "lesson|question|summary"
    uuid entity_id
    text from_lang
    text to_lang
    text method "human|machine"
    text status
  }
  review_queue {
    uuid id PK
    text entity_type
    uuid entity_id
    text reason "ai_generated|machine_translated|reported"
    text state "open|approved|rejected|edited"
    uuid reviewer_id FK
    text notes
  }
  attempts {
    uuid id PK "client uuidv7 (idempotency)"
    uuid profile_id FK
    uuid question_id FK
    text context "lesson_check|practice|quiz|placement"
    boolean correct
    jsonb response
    int time_ms
    timestamptz answered_at "device clock"
    timestamptz received_at "server clock"
  }
  mastery {
    uuid profile_id PK,FK
    uuid concept_id PK,FK
    real p_known
    int n_attempts
    timestamptz next_review_at
    real sr_interval_days
  }
  xp_events {
    uuid id PK
    uuid profile_id FK
    text reason
    int amount
    timestamptz at
  }
  badges {
    text code PK
    jsonb name_i18n
    jsonb rule
  }
  user_badges {
    uuid profile_id PK,FK
    text badge_code PK,FK
    timestamptz awarded_at
  }
  chats {
    uuid id PK
    uuid profile_id FK
    text tool "tutor|homework|photo|summary|quiz"
    text title
    timestamptz started_at
  }
  messages {
    uuid id PK
    uuid chat_id FK
    text role "user|assistant"
    text content_redacted
    jsonb citations
    text model
    int tokens_in
    int tokens_out
  }
  content_packs {
    uuid id PK
    smallint grade_level
    text subject_code
    text lang
    int version
    bigint size_bytes
    text storage_path
    text sha256
  }
  downloads {
    uuid profile_id PK,FK
    uuid pack_id PK,FK
    int version
    text state "queued|partial|done"
  }
  feedback {
    uuid id PK
    uuid profile_id FK
    text target_type "message|lesson|question"
    uuid target_id
    smallint rating "-1|1"
    text report_reason
    text comment
  }
  usage_limits {
    uuid profile_id PK,FK
    date day PK
    int ai_requests
    int ai_limit
  }
  feature_flags {
    text key PK "e.g. auth.phone_otp, ai.daily_limit"
    boolean enabled
    jsonb rollout "percent, roles, value"
    timestamptz updated_at
  }
  audit_log {
    bigint id PK
    uuid actor_id FK
    text action "review.approve, flag.update, user.delete ..."
    text entity_type
    uuid entity_id
    jsonb detail
    timestamptz at
  }
  sync_queue {
    uuid op_id PK "client op id"
    uuid account_id FK
    text op_type
    text state "applied|rejected"
    timestamptz applied_at
  }
```

Notes

- `sync_queue` on the server is the **idempotency ledger** for applied client operations. The pending queue itself lives in IndexedDB on the device.
- `usage_limits` is the durable daily record. Upstash Redis holds the hot counter, and Postgres gets a nightly roll-up.
- `feature_flags` and `audit_log` are admin tables: flags are read by everyone and written only by admins; the audit log is append-only and admin-readable.
