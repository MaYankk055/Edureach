# Curriculum discrepancies

Mismatches between the owner's curriculum list ([curriculum/source-list.md](curriculum/source-list.md))
and the official NCERT/CBSE syllabus. **Nothing below has been fixed silently**: the tree in
`curriculum/curriculum.json` follows the owner's list exactly, plus EduReach-designed language units
where the list gives only strands. Each item needs a decision from the owner.

Checked on 2026-11-19 by Claude (AI). Status values:

- **verified**: checked against an official NCERT file or more than one agreeing source (named).
- **needs verification**: likely, from memory or a single unofficial source. A person must check the
  official chapter list on [ncert.nic.in/textbook.php](https://ncert.nic.in/textbook.php) before acting.

I could not open NCERT's table-of-contents pages directly (the textbook site is script-driven), so
chapter names below come from the sources named against each item.

## 1. The list mixes old and new NCERT textbooks (most important)

NCERT is replacing all textbooks under NCF-SE 2023 in stages: Classes 1–2 in 2023-24, Classes 3 and 6
in 2024-25, Classes 4, 5, 7 and 8 in 2025-26, and Class 9 in 2026-27 (released in parts).
**Status: verified** for the overall rollout (education portals agree; first-edition dates are
printed in the NCERT PDFs, e.g. Ganita Prakash Grade 7 Part I, April 2025; Curiosity Grade 8, June 2025).

| Class | Owner's list follows                                                           | Current NCERT book (2026-27)                                                                                                                                         | Status                                                   |
| ----- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| 1–2   | Theme names (English, Hindi), topic names (Maths)                              | Mridang (English), Sarangi (Hindi), Joyful Mathematics. Chapter titles differ from the list.                                                                         | needs verification                                       |
| 3–5   | Theme names                                                                    | Santoor (English), Veena (Hindi), Maths Mela, Our Wondrous World (EVS)                                                                                               | verified (book names); chapter titles needs verification |
| 6     | **New books** (Ganita Prakash, Curiosity, Exploring Society)                   | Same                                                                                                                                                                 | partly verified, see §3                                  |
| 7     | **Old books** (e.g. Maths "Simple Equations", Science "Nutrition in Plants")   | Ganita Prakash Grade 7 (Parts I and II), Curiosity Grade 7, Exploring Society Grade 7                                                                                | verified that new books exist; list is out of date       |
| 8     | **Old books** (e.g. Maths "Introduction to Graphs", Science "Crop Production") | Ganita Prakash Grade 8 (Parts I and II), Curiosity Grade 8                                                                                                           | verified that new books exist; list is out of date       |
| 9     | **Old (rationalised) books**                                                   | New books for 2026-27 (reported titles: Ganita Manjari, Exploration, Understanding Society: India and Beyond, Kaveri, Ganga, Sharada), some parts released Sept 2026 | needs verification (portal reports only)                 |
| 10–12 | Rationalised books (2023)                                                      | Same, as far as known                                                                                                                                                | needs verification                                       |

Reported new chapter lists (secondary sources, not yet checked against the NCERT PDFs):

- **Class 7 Ganita Prakash Part I** (8 chapters): Large Numbers Around Us; Arithmetic Expressions;
  A Peek Beyond the Point; Expressions using Letter-Numbers; Parallel and Intersecting Lines; Number
  Play; A Tale of Three Intersecting Lines; Working with Fractions. Part II: not found.
- **Class 8 Ganita Prakash** Part I: A Square and A Cube; Power Play; A Story of Numbers;
  Quadrilaterals; Number Play; We Distribute, Yet Things Multiply; Proportional Reasoning-1. Part II:
  Fractions in Disguise; The Baudhayana-Pythagoras Theorem; Proportional Reasoning-2; Exploring Some
  Geometric Themes; Tales by Dots and Lines; Algebra Play; Area. (Two sources agree.)
- **Class 7 Curiosity**: 12 chapters; only chapter 1 confirmed ("The Ever-Evolving World of Science").
- **Class 8 Curiosity**: 13 chapters; confirmed: 1 "Exploring the Investigative World of Science",
  2 "The Invisible Living World: Beyond Our Naked Eye", 12 "How Nature Works in Harmony",
  13 "Our Home: Earth, a Unique Life Sustaining Planet". **There may be no chapter called "Force and
  Pressure"** in the new book (pilot chapter 3); EduReach's existing Class 8 chapter "Exploring forces"
  was written to the new book.
- **Class 5 Our Wondrous World**: 10 chapters in 5 units; confirmed titles include Water – The Essence
  of Life, Journey of a River, Our School – A Happy Place, Our Vibrant Country, Some Unique Places,
  Energy – How Things Work, Rhythms of Nature, Earth – Our Shared Home. None match the list's EVS
  headings.

**Decision needed:** follow the current NCERT books (rewrite the Class 7–9 entries) or keep the old
book structure (still common in exam-prep material)?

## 2. Copy errors in the list

| Item                                      | Problem                                                                                                                                                                          | Status                   |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| Classes 3, 4 and 5 English, Hindi and EVS | Identical chapter lists in all three classes. Almost certainly a copy error; the real books differ per class.                                                                    | verified (by inspection) |
| Classes 1 and 2 English and Hindi         | Identical lists in both classes.                                                                                                                                                 | verified (by inspection) |
| Classes 3–5 EVS                           | "Family and Community, Plants and Animals, …" are NCF themes, not chapter names.                                                                                                 | needs verification       |
| Classes 6–12 English, Hindi, Sanskrit     | Only strands (Prose, Poetry, Grammar, Comprehension). EduReach designed units instead (curriculum/language-units.json), flagged "designed by EduReach, not NCERT chapter names". | as instructed            |

## 3. Chapters missing, merged or renamed

| Class / subject  | In the list                                  | Official (as far as known)                                                                                                                                                                                                                     | Status             |
| ---------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| 6 Maths          | 9 chapters                                   | Ganita Prakash 6 also has "Playing with Constructions"; "Integers" is titled "The Other Side of Zero"; "Data Handling" is "Data Handling and Presentation"                                                                                     | needs verification |
| 6 Social Science | "Grassroots Democracy" (1 entry)             | Exploring Society 6 has three Grassroots Democracy parts and "The Value of Work"; "Economic Activities" is "Economic Activities Around Us"                                                                                                     | needs verification |
| 11 Physics       | "Mechanical Properties of Solids and Fluids" | Two NCERT chapters (Solids; Fluids). "Thermal Properties" is "Thermal Properties of Matter".                                                                                                                                                   | needs verification |
| 11 Biology       | "Morphology and Anatomy of Flowering Plants" | Two chapters (Morphology; Anatomy). "Structural Organisation in Animals" seems to be missing from the list.                                                                                                                                    | needs verification |
| 11 Chemistry     | 9 chapters                                   | Matches the 2023 rationalised book (Hydrogen, s-/p-block and Environmental Chemistry were removed), as far as known. The prompt's worry about missing Chemistry chapters is probably unfounded.                                                | needs verification |
| 12 Chemistry     | 10 chapters                                  | Matches the rationalised book, as far as known.                                                                                                                                                                                                | needs verification |
| 10 Economics     | "Consumer Rights"                            | In the rationalised syllabus this is for project work, not an examined chapter.                                                                                                                                                                | needs verification |
| 11 Accountancy   | 7 chapters                                   | "Recording of Transactions" is two chapters (I and II) in NCERT; "Financial Statements" is two (I and II).                                                                                                                                     | needs verification |
| 11–12 languages  | No English, Hindi or Sanskrit listed         | CBSE Classes 11–12 have English Core (and Hindi) papers. EduReach already has one English chapter in each of Classes 11 and 12, kept as "supplementary".                                                                                       | needs verification |
| 1–2 EVS          | No EVS listed                                | Correct under NCF-FS: Classes 1–2 have no separate EVS book. EduReach has Class 1 and Class 2 EVS chapters (My body; Plants around us), kept as "supplementary". **Decision needed:** keep, or fold into the language and maths books' themes. | verified (NCF-FS)  |

## 4. Errors in EduReach's existing content found during this check

| Chapter                       | Problem                                                                                                                                                                                                                                                                        | Status                                                           |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| `g12-economics-demand`        | Placed in Class 12. In CBSE, Introductory Microeconomics (demand) is a Class 11 book, as the owner's list says; Class 12 has Macroeconomics and Indian Economic Development. Its `ncert_ref` wrongly says "Class 12". Kept as supplementary; should move to Class 11 "Demand". | verified against the owner's list; CBSE split needs verification |
| `g8-maths-squares-and-cubes`  | Covers both "Squares and Square Roots" and "Cubes and Cube Roots" (two chapters in the old list, one in Ganita Prakash 8). Linked to the first.                                                                                                                                | as noted                                                         |
| `g5-maths-perimeter-and-area` | The list's Class 5 has "Area and Volume" and Class 4 has "Perimeter and Area". Kept as supplementary in Class 5.                                                                                                                                                               | as noted                                                         |

## Sources consulted

- NCERT PDFs (first-edition and reprint notices): [Ganita Prakash 7 Part I](https://www.ncert.nic.in/textbook/pdf/gegp1ps.pdf), [Ganita Prakash 8 Part I](https://www.ncert.nic.in/textbook/pdf/hegp1ps.pdf), [Curiosity 7](https://www.ncert.nic.in/textbook/pdf/gecu1ps.pdf), [Curiosity 8](https://www.ncert.nic.in/textbook/pdf/hecu1ps.pdf)
- CIET audio-book listings: [Our Wondrous World](https://ciet.ncert.gov.in/audio-book/148), [Ganita Prakash](https://ciet.ncert.gov.in/audio-book/155)
- Secondary (unofficial, used only for "needs verification" items): [Teachoo Class 8](https://www.teachoo.com/class-8/), [Teachoo Class 7](https://teachoo.com/subjects/cbse-maths/class-7), [PW: new Class 9 textbooks 2026-27](https://www.pw.live/school-prep/exams/ncert-released-new-class-9-textbooks-for-2026-27), [learnify: new NCERT textbooks 2026-27](https://www.learnify.bh/blog/new-ncert-textbooks-class-1-to-12), [edurev: Our Wondrous World Class 5](https://edurev.in/courses/118455_Our-Wondrous-World-Class-5-New-NCERT), [collegedunia: Curiosity 8 chapter 1](https://collegedunia.com/articles/e-1731-ncert-pdf-class-8-science-curiosity-chapter-1-exploring-the-investigative-world-of-science)
