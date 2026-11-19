# EduReach AI — Architecture

Rendered diagrams: [system](diagrams/system-architecture.svg) · [chat tutor](diagrams/chat-tutor-sequence.svg) · [sync](diagrams/sync-sequence.svg). Sources are the Mermaid blocks below; re-render with `scripts/tools/render-diagrams.sh`.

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

Free-tier limits change. Check the vendors' pricing pages before relying on them; the current notes are in [deployment.md](../operations/deployment.md).

## 4. Repository layout

```
Edureach/
├─ src/
│  ├─ app/                 # Next.js App Router: screens, layouts, API routes (ai, health, sync), service worker
│  ├─ components/          # UI grouped by feature: ai, content, learning, offline, roles, shell, ui …
│  ├─ lib/
│  │  ├─ ai/               # provider adapter (Gemini/Claude/mock), prompts, guardrails, retrieval
│  │  ├─ content/          # schemas, pack loading; pipeline/ = validate, build, quality gates, review
│  │  ├─ engine/           # BKT, spaced repetition, recommendations, badges (pure TS, shared)
│  │  ├─ offline/          # Dexie database, downloads, sync queue
│  │  ├─ profiles/ roles/  # learner profiles and PINs; teacher/parent/admin data
│  │  └─ env.ts …          # validated environment and small shared helpers
│  ├─ messages/            # en.json, hi.json, gu.json
│  └─ stores/              # zustand app store (theme, language, beta switch)
├─ content/                # lesson chapters (JSON), sources and licences, subject list
├─ curriculum/             # planned chapter tree (Classes 1–12), coverage, discrepancies
├─ supabase/               # migrations (SQL + RLS), seed, database tests
├─ public/                 # icons, brand; content/ and content-beta/ are built packs (git-ignored)
├─ scripts/
│  ├─ content/             # `pnpm content …` pipeline CLI
│  ├─ curriculum/          # build the chapter tree and progress report
│  ├─ qa/                  # smoke test, Lighthouse, live AI check
│  └─ tools/               # TypeScript runner, diagram renderer
├─ e2e/                    # Playwright tests (phone + desktop, offline, axe)
├─ docs/                   # see docs/README.md
└─ .github/workflows/      # CI, post-deploy smoke test, weekly backup
```

## 5. Security boundaries

- **No provider keys on the client.** All AI calls go through `/api/ai/*`, and `src/lib/ai` is marked `server-only`.
- **RLS everywhere.** Policy helpers are in a non-exposed `private` schema. The browser uses the Supabase anon key and RLS limits each user to their own rows. The service-role key is used only in server code for sync and the pipeline.
- **Minors.** No personal data leaves the device until consent is recorded (`profiles.consent_status = 'granted'`). Guest mode never syncs.
- **Logging.** Prompts and responses are stored only after PII redaction, with 90-day retention.
