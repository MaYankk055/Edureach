# Content

Lessons and questions for EduReach AI. Everything a learner reads comes from the files in this
folder, through the content pipeline (`pnpm content …`, see ADR-0016 in
[docs/architecture/tech-decisions.md](../docs/architecture/tech-decisions.md)).

| Path                  | What it holds                                                                |
| --------------------- | ---------------------------------------------------------------------------- |
| `sources.json`        | Every source with its URL, licence, attribution and whether we may copy text |
| `curriculum.json`     | The subject tree for Classes 1–12 (structure for every class)                |
| `chapters/<key>.json` | One chapter: its concepts, each with a lesson and questions in en, hi, gu    |

## Licensing rules (ADR-0009)

- Write **original** text aligned to NCERT learning outcomes. Never copy sentences, examples or
  pictures from NCERT, DIKSHA or Khan Academy. Cite the textbook chapter in `ncert_ref`.
- Every chapter names a `source` from `sources.json`. The build fails if it is missing.
- Text copied from an openly licensed source (CC BY, CC BY-SA, public domain) needs its own source
  entry with `redistributable: true` and the exact attribution the licence asks for.

## Chapter file

```jsonc
{
  "key": "g6-maths-prime-time",          // also the file name
  "board": "CBSE", "grade": 6, "subject": "maths", "number": 5,
  "title": { "en": "…", "hi": "…", "gu": "…" },
  "ncert_ref": "Ganita Prakash (Class 6), Chapter 5: Prime Time",
  "source": "ncert-ganita-prakash",
  "origin": "ai_generated",               // or "authored" when a person wrote it
  "translation": { "en": "original", "hi": "machine", "gu": "machine" },
  "concepts": [
    {
      "slug": "g6-maths-factors-multiples",  // unique everywhere, never reused
      "title": { "en": "…", "hi": "…", "gu": "…" },
      "est_minutes": 8,
      "prerequisites": [],                    // slugs to learn first
      "lesson": { "en": { … }, "hi": { … }, "gu": { … } },
      "questions": [ … ],
      "review": {}                            // filled in by `pnpm content approve`
    }
  ]
}
```

**Lesson** (per language): `objectives` (1–4), `blocks` (2–14) and `key_terms`. Block types:

| `type`     | Fields                                   | Use for                                                |
| ---------- | ---------------------------------------- | ------------------------------------------------------ |
| `text`     | `title?`, `text`                         | Explanations. `**bold**`; a blank line = new paragraph |
| `example`  | `title?`, `problem`, `steps[]`, `answer` | Worked examples                                        |
| `activity` | `title?`, `text`                         | Something to do at home with simple objects            |
| `tip`      | `text`                                   | A memory aid or a common mistake                       |
| `visual`   | `visual`, `alt`, `caption?`              | A diagram the app draws (below)                        |

Visuals are drawn by the app from data, so they cost a few bytes and work offline:
`count` (groups of dots, squares or stars), `fraction` (a bar with shaded parts), `number-line`
(with marked points and jump arrows) and `grid` (rows × columns, some shaded). `alt` is required.

**Questions**: `mcq` (2–5 options, exactly one correct) or `fill` (the stem contains `___`; extra
accepted answers go in `accept`). Each has a `hint` (optional), an `explanation` and a `difficulty`
from 0 to 1. Mark **exactly three** questions `"check": true`: they form the lesson check. The
rest are practice. Typed answers are matched leniently: case, punctuation, Hindi and Gujarati
digits and the minus sign don't matter.

## Review workflow

AI-written and machine-translated text stays hidden from learners until a person approves it.
The unit of review is **one concept in one language** (the lesson and all its questions).

```bash
pnpm content validate                 # schema, links, prerequisites, licences
pnpm content status                   # what is published, waiting or changed
pnpm content build --preview && pnpm dev   # read everything at http://localhost:3000/review
pnpm content approve g6-maths-factors-multiples --lang en --by "Your name"
pnpm content approve g6-maths-prime-time --by "Your name"   # whole chapter, all languages
pnpm content reject g6-maths-prime-numbers --lang gu --by "Your name" --notes "Wrong term for prime"
pnpm content build                    # rebuild packs; commit the changed chapter files
```

A decision stores a hash of the reviewed text. Editing the lesson or any of its questions puts
that concept and language back into review (`pnpm content status` shows `changed`).

**Reviewing in the app.** A reviewer account (`public.users.role = 'reviewer'`, set by an admin)
can approve or reject at `/review`. Then `pnpm content pull-reviews` (needs
`SUPABASE_SERVICE_ROLE_KEY` in `.env.local`) copies those decisions into these files.

## Publishing to Supabase

`pnpm content build` also writes `supabase/content/content.sql`. It is safe to run again: it keeps
review decisions made in the app unless the text changed. Apply it after the migrations, with
`psql "$DB_URL" -f supabase/content/content.sql` or the Supabase SQL editor.

`pnpm content coverage` loads the migrations and that SQL into an in-process Postgres (PGlite) and
writes [docs/content/coverage.md](../docs/content/coverage.md).
