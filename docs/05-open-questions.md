# Open questions for the product owner

## Carried over from the first build (decided 2026-11-17, assumed still valid)

| #   | Question          | Decision                                                                                            |
| --- | ----------------- | --------------------------------------------------------------------------------------------------- |
| Q1  | LLM budget        | Free option: Gemini API free tier; Claude adapter kept but off (ADR-0005)                           |
| Q2  | Embeddings        | Gemini embedding model (free tier) + full-text search hybrid (ADR-0007)                             |
| Q3  | Licensing         | Original lessons aligned to NCERT outcomes, cite + link-out (ADR-0009)                              |
| Q4  | Phone OTP         | Deferred; Google + Email OTP + guest only; Phone tab shown as "soon" (ADR-0012)                     |
| Q5  | GitHub            | Repo `MaYankk055/Edureach` (new repo, 2026-11-18; first build kept on branch `archive/notebook-v1`) |
| Q6  | Domain            | Free `*.vercel.app` subdomain, chosen at deploy time (Phase 8)                                      |
| Q7  | Scope vs deadline | Core slice = Gr 1–5 Maths/EVS + Gr 6–8 Maths/Science. Gr 9–10 only after Phase 5 exit criteria pass |
| Q8  | Board priority    | CBSE/NCERT first, GSEB mapping second                                                               |

## Resolved (2026-11-18)

| #     | Question                | Decision                                                                                                                                                    |
| ----- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q9    | Brand and layout mockup | Approved with a change: professional colours (blue / slate) instead of teal / turmeric                                                                      |
| Q10   | Supabase project        | Reuse the existing project `lkslumhmisunukwcybsf`; Phase 1 migrations replace its old schema                                                                |
| Q11   | Supabase keys           | Provided (publishable + secret); stored only in `.env.local`, never committed. The secret key was shared in chat, so rotate it in the dashboard after setup |
| Q1–Q8 | Carried-over decisions  | Confirmed                                                                                                                                                   |

## Open

| #   | Question                                                                                                                                                                                  | Needed by                      | Default if no answer                                        |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | ----------------------------------------------------------- |
| Q9  | Approve the brand and layout mockup (`docs/design/`)? Any colour, name or layout changes?                                                                                                 | Start of Phase 1               | Build as mocked                                             |
| Q10 | Reuse the existing Supabase project (`lkslumhmisunukwcybsf`) or create a fresh one for the restart? Its old schema would be replaced by Phase 1 migrations.                               | Phase 1                        | Reuse it and reset the schema                               |
| Q11 | Supabase keys: anon key and project URL go in Vercel/`.env.local` (safe to share in chat); the service-role key and DB password should be entered by you directly, never pasted into chat | Phase 1 (testing sign-in live) | Build and test against local Postgres; live test in Phase 8 |
| Q12 | Gemini API key (free, from Google AI Studio)                                                                                                                                              | Phase 4                        | Mock provider until provided                                |
