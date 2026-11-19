# Limitations and roadmap

## Known limitations (2026-11-19)

### Content

- **Broad but thin, and mostly unreviewed.** 57 chapters, 81 topics: every subject in every class
  (CBSE, classes 1–12) has at least one chapter; the Maths and Science/EVS/Physics chapters have two
  topics each. The full NCERT syllabus is about 700 chapters. Lessons were written with AI help. 2 topics
  were approved by the owner; the other 79 were
  approved on 2026-11-19 by an **AI review delegated by the owner** (every English lesson and
  question read for accuracy; Hindi and Gujarati checked against English for answers, numbers and
  structure, with a wording spot-check). A human teacher's spot-check is still advised before the
  pilot, and is listed below.
- **Hindi and Gujarati are machine-written** (lessons and app text) and need a native speaker.
- Classes 9–10 are planned only after the offline exit criteria (now met; owner decision Q7).
- No video or images beyond simple diagrams; the 50 MB-per-subject budget (FR-OFF-2) is unused.
- CBSE only; the GSEB board can be picked but has no separate content.

### Learning engine

- BKT parameters are the same defaults for every topic; they are not yet fitted to real data.
- Placement is one question per topic; it estimates a starting point, not a level.

### AI

- Depends on the Gemini free tier: rate limits and busy periods (retries and a fallback model
  soften this). Free-tier inputs may be used by Google to improve its products; the privacy
  policy says so, and personal data is redacted first.
- Redaction catches phone numbers, e-mail addresses and Aadhaar numbers, not postal addresses or
  names.
- Retrieval is keyword-based (MiniSearch) over published lessons; with few lessons, many
  questions have nothing to cite, and the tutor then says so.
- Speech input is not built; read-aloud uses the phone's own voices, which may be missing for
  Gujarati on some phones.
- No on-device language model (FR-OFF-4's experimental flag is not built).

### Product

- Phone-number sign-in is off (SMS costs; ADR-0012).
- Badges and lesson progress stay on the phone; only answers, XP and settings sync. A learner who
  switches phones keeps mastery and XP but not badges.
- Assignments are practice sets over topics; there are no fixed quizzes with deadlines or grades.
- Parent summaries are in the app only (no e-mail or WhatsApp).
- No account deletion or data export screen yet (on request, by the admin through Supabase).
  Required by the privacy policy before a public launch.
- Tested on Chrome (Android emulation and desktop) only; Firefox, Safari and real low-end phones
  are part of the pilot.

### Operations

- Free plans: no point-in-time recovery (weekly encrypted dumps instead), Supabase projects
  pause after a week without use, Vercel Hobby is for non-commercial use.
- No error-tracking service (owner decision); JSON logs in Vercel only.
- Burst limits are per server instance; the daily AI allowance in Postgres is the hard limit.
- `script-src 'unsafe-inline'` in the CSP (static pages can't use nonces).

## Roadmap

### Before the pilot (must)

1. A teacher spot-checks the pilot topics, and native speakers check Hindi and Gujarati (lessons
   and app text); fix anything found with `pnpm content` (an edited lesson goes back to review).
2. Deploy to Vercel, set up backups, and run the first restore drill ([deployment.md](../operations/deployment.md)).
3. Data export and account deletion screens (Settings → Account).
4. Test on two real low-end Android phones and on Safari (iPhone) if pilot families use them.

### After the pilot (should)

5. Fit BKT parameters per topic from pilot data; recalibrate placement.
6. Sync badges and lesson progress; restore everything on a new phone after sign-in.
7. More content: more chapters in every subject towards the full NCERT syllabus; images.
8. Semantic retrieval (embeddings in pgvector, already in the schema) alongside keywords.
9. Speech input for classes 1–3 (voice-first mode, FR-SAFE).
10. Teacher quizzes with fixed questions and due dates; printable worksheets.

### Later (could)

11. Weekly parent summary by WhatsApp or SMS (opt-in).
12. GSEB board content; more Indian languages through the same i18n and content pipeline.
13. On-device model for the offline tutor where phones can run it.
14. Error tracking (Sentry) and a usage dashboard for the organisation running EduReach.
