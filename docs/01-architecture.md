# EduReach AI — Architecture

Rendered diagrams: [system](diagrams/system-architecture.svg) · [chat tutor](diagrams/chat-tutor-sequence.svg) · [sync](diagrams/sync-sequence.svg). Sources are the Mermaid blocks below; re-render with `scripts/render-diagrams.sh`.

## 1. System context

```mermaid
flowchart LR
  subgraph Device["Student device (Android Chrome, low-end)"]
    UI["Next.js PWA UI<br/>React 19 + Tailwind + shadcn/ui"]
    SW["Service Worker (Serwist)<br/>precache shell, runtime cache"]
    IDB[("IndexedDB (Dexie)<br/>packs, questions, BM25 index,<br/>progress, sync_queue, chat drafts")]
    ENG["Adaptive engine (pure TS)<br/>BKT + spaced repetition"]
    OFFT["Offline tutor<br/>MiniSearch BM25 + hint templates<br/>(opt. WebLLM, experimental)"]
    UI <--> ENG
    UI <--> OFFT
    UI <--> IDB
    OFFT <--> IDB
    SW <--> UI
  end

  subgraph Edge["Cloudflare (DNS / CDN)"]
    CDN["Static assets + content packs"]
  end

  subgraph Vercel["Vercel (Next.js server)"]
    RH["Route Handlers /api/*<br/>Zod validation, Bearer auth, rate limit"]
    AIP["AI proxy + provider adapter<br/>prompt templates, guardrails,<br/>PII redaction, streaming"]
    SYNC["Sync endpoint<br/>idempotent batch upsert"]
    RH --> AIP
    RH --> SYNC
  end

  subgraph Supabase["Supabase"]
    AUTH["Auth<br/>Google / Email OTP"]
    PG[("Postgres + RLS<br/>+ pgvector + FTS")]
    ST["Storage<br/>pack zips, images, audio"]
  end

  REDIS[("Upstash Redis<br/>rate limits, usage counters")]
  LLM["LLM provider adapter<br/>Gemini free tier (default)<br/>Claude (optional)"]
  EMB["Embeddings<br/>Gemini embedding (free tier)"]
  SENTRY["Sentry"]

  UI -- "HTTPS (when online)" --> RH
  UI -- "auth SDK" --> AUTH
  UI -- "download packs" --> CDN
  CDN --> ST
  SYNC --> PG
  AIP --> REDIS
  AIP --> LLM
  AIP --> EMB
  AIP -- "RAG: hybrid search" --> PG
  RH -.-> SENTRY

  subgraph Pipeline["Content pipeline (TypeScript CLI; Python only for PDF ingest/embedding)"]
    ING["ingest → clean → chunk by concept → tag"]
    EMBJ["embed"]
    AIS["AI-assisted simplify / translate"]
    REV["human review (Reviewer UI)"]
    PUB["publish: DB rows + pack zips"]
    ING --> EMBJ --> AIS --> REV --> PUB
  end
  PUB --> PG
  PUB --> ST
  EMBJ --> EMB
```

## 2. Key flows

### 2.1 Chat Tutor (online)

```mermaid
sequenceDiagram
  participant S as Student UI
  participant API as /api/ai/chat
  participant RL as Upstash (rate limit)
  participant G as Guardrails
  participant DB as Postgres (pgvector + FTS)
  participant L as LLM adapter
  S->>API: POST {profileId, message, lessonCtx, lang} + session
  API->>API: Zod validate, auth, consent check
  API->>RL: incr usage(profile, day)
  RL-->>API: ok / limit reached
  API->>G: moderate input, redact PII, injection check
  API->>DB: hybrid search (vector + BM25) filtered by grade, subject, lang, status=published
  DB-->>API: top-k chunks with lesson ids
  API->>L: system prompt (grade band, Socratic) + chunks + user msg
  L-->>API: token stream
  API->>G: output moderation (streamed, sentence buffer)
  API-->>S: SSE stream + citations [lessonId]
  API->>DB: persist message + redacted log
```

### 2.2 Offline → online sync

```mermaid
sequenceDiagram
  participant UI as UI
  participant Q as IndexedDB sync_queue
  participant SW as Service Worker
  participant API as /api/sync
  participant DB as Postgres
  UI->>Q: enqueue {id: uuidv7, type: attempt, payload}
  Note over UI,Q: Works fully offline
  SW->>SW: online event / periodic retry with backoff
  SW->>API: POST batch (≤ 100 ops)
  API->>DB: INSERT ... ON CONFLICT (id) DO NOTHING (attempts)<br/>UPSERT where updated_at newer (settings)
  DB-->>API: applied ids
  API-->>SW: {applied:[...], rejected:[...]}
  SW->>Q: delete applied, mark rejected
  API->>DB: recompute mastery server-side (authoritative)
```

## 3. Deployment view

| Component               | Host                                 | Free tier                                                                                 |
| ----------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------- |
| Next.js app (UI + API)  | Vercel Hobby                         | Yes (non-commercial use)                                                                  |
| Postgres, Auth, Storage | Supabase Free                        | Yes (500 MB DB, 1 GB storage; pauses after inactivity)                                    |
| Rate limiting           | Upstash Redis Free                   | Yes                                                                                       |
| DNS/CDN                 | Cloudflare Free                      | Yes                                                                                       |
| Errors                  | Sentry Developer                     | Yes                                                                                       |
| LLM, vision, embeddings | Gemini API (Google AI Studio)        | Yes, rate-limited per project; free-tier inputs may be used by Google to improve products |
| Claude API              | Optional provider behind the adapter | No free tier; off by default                                                              |
| SMS OTP                 | —                                    | Deferred (no free option)                                                                 |

Free-tier limits change. They will be re-checked against the vendors' pricing pages in Phase 8 and recorded in `docs/04-cost-and-free-tiers.md`.

## 4. Repository layout

```
edureach-ai/
├─ src/
│  ├─ app/                 # Next.js App Router (routes, layouts, route handlers in app/api)
│  ├─ components/          # UI (shadcn/ui based)
│  ├─ features/            # feature modules: tutor, quiz, lessons, downloads, teacher …
│  ├─ lib/
│  │  ├─ adaptive/         # BKT, prerequisite graph, spaced repetition (pure TS, shared)
│  │  ├─ ai/               # provider adapter, prompts, guardrails (server-only)
│  │  ├─ db/               # Drizzle schema + queries (server-only)
│  │  ├─ offline/          # Dexie schema, sync queue, BM25 index
│  │  └─ env.ts            # Zod-validated environment
│  ├─ i18n/                # next-intl config
│  └─ messages/            # en.json, hi.json, gu.json
├─ public/brand/           # logo mark and brand assets (original artwork)
├─ supabase/               # migrations (SQL, incl. RLS), seed.sql, config.toml
├─ scripts/content/        # content pipeline CLI (validate, build, review, coverage), ADR-0016
├─ content/                # chapter JSON, sources and licences, curriculum tree
├─ e2e/                    # Playwright tests (incl. offline)
├─ docs/                   # requirements, architecture, ER, ADRs, guides
└─ .github/workflows/      # CI
```

## 5. Security boundaries

- **No provider keys on the client.** All AI calls go through `/api/ai/*`, and `src/lib/ai` is marked `server-only`.
- **RLS everywhere.** Policy helpers are in a non-exposed `private` schema. The browser uses the Supabase anon key and RLS limits each user to their own rows. The service-role key is used only in server code for sync and the pipeline.
- **Minors.** No personal data leaves the device until consent is recorded (`profiles.consent_status = 'granted'`). Guest mode never syncs.
- **Logging.** Prompts and responses are stored only after PII redaction, with 90-day retention.
