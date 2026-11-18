import { describe, expect, it } from "vitest";
import type { Catalog } from "@/lib/content/types";
import type { LocalAttempt } from "@/lib/content/types";
import type { LocalXpEvent } from "@/lib/db";
import { replay } from "@/lib/engine";
import { toEngineAttempt } from "@/lib/learning/learner";
import { csvCell, fileSlug, toCsv } from "./csv";
import { band, classCsv, conceptIndex, heatmap, weakConcepts } from "./report";
import type { MasteryRow, ProgressRow } from "./queries";
import { weekFromDevice, weekFromServer, weekHeadline } from "./week";

describe("csv", () => {
  it("quotes commas, quotes and newlines", () => {
    expect(csvCell('say "hi", ok')).toBe('"say ""hi"", ok"');
    expect(csvCell("two\nlines")).toBe('"two\nlines"');
    expect(csvCell(null)).toBe("");
    expect(csvCell(0)).toBe("0");
  });
  it("neutralises spreadsheet formulas in text", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("+91")).toBe("'+91");
    expect(csvCell("@x")).toBe("'@x");
    expect(csvCell(-3)).toBe("-3"); // numbers stay numbers
  });
  it("adds a BOM and CRLF line ends", () => {
    expect(toCsv(["a", "b"], [["आशा", 1]])).toBe("﻿a,b\r\nआशा,1\r\n");
  });
  it("makes file names", () => {
    expect(fileSlug("Class 4A (Maths)")).toBe("class-4a-maths");
    expect(fileSlug("कक्षा 4")).toBe("कक्षा-4");
    expect(fileSlug("!!!")).toBe("class");
  });
});

const catalog = {
  version: "1",
  sources: {},
  subjects: [
    {
      key: "s",
      id: "s",
      board: "CBSE",
      grade: 4,
      code: "maths",
      name: { en: "Maths" },
      sort: 1,
      chapters: [
        {
          key: "ch",
          id: "ch",
          number: 1,
          title: { en: "Numbers" },
          ncertRef: null,
          source: "x",
          packBytes: {},
          concepts: [
            {
              slug: "a",
              id: "c1",
              title: { en: "Place, value" },
              estMinutes: 5,
              prerequisites: [],
              published: ["en"],
            },
            {
              slug: "b",
              id: "c2",
              title: { en: "=Sum" },
              estMinutes: 5,
              prerequisites: [],
              published: ["en"],
            },
          ],
        },
      ],
    },
  ],
} as unknown as Catalog;

const m = (
  profile_id: string,
  concept_id: string,
  p_known: number,
  n_attempts = 3,
): MasteryRow => ({
  profile_id,
  concept_id,
  p_known,
  n_attempts,
});

describe("teacher report", () => {
  const mastery = [
    m("p1", "c2", 0.2),
    m("p1", "c1", 0.96),
    m("p2", "c2", 0.3),
    m("p2", "c1", 0.5, 0),
  ];
  const concepts = conceptIndex(catalog);

  it("bands cells", () => {
    expect(band(undefined)).toBe("none");
    expect(band(m("p", "c", 0.99, 0))).toBe("none");
    expect(band(m("p", "c", 0.95))).toBe("mastered");
    expect(band(m("p", "c", 0.8))).toBe("high");
    expect(band(m("p", "c", 0.5))).toBe("mid");
    expect(band(m("p", "c", 0.1))).toBe("low");
  });

  it("orders heatmap columns by syllabus and skips unpractised cells", () => {
    const h = heatmap([...mastery, m("p1", "zz-unknown", 0.5)], concepts);
    expect(h.concepts).toEqual(["c1", "c2", "zz-unknown"]);
    expect(h.cell("p1", "c1")?.p_known).toBe(0.96);
  });

  it("finds weak concepts", () => {
    expect(weakConcepts(mastery)).toEqual([
      { conceptId: "c2", struggling: 2, practised: 2, avgPKnown: 0.25 },
    ]);
  });

  it("exports the class as CSV", () => {
    const progress: ProgressRow[] = [
      {
        profile_id: "p1",
        nickname: "Asha",
        avatar: "sun",
        grade_level: 4,
        joined_at: "2026-11-01T10:00:00Z",
        last_active: "2026-11-18T10:00:00Z",
        answered_7d: 4,
        correct_7d: 3,
        xp_7d: 40,
        concepts_practised: 2,
        concepts_mastered: 1,
      },
      {
        profile_id: "p2",
        nickname: "Ravi, Jr",
        avatar: "moon",
        grade_level: 4,
        joined_at: "2026-11-02T10:00:00Z",
        last_active: null,
        answered_7d: 0,
        correct_7d: 0,
        xp_7d: 0,
        concepts_practised: 1,
        concepts_mastered: 0,
      },
    ];
    const csv = classCsv(progress, mastery, concepts, (t) => t.en);
    const lines = csv.replace("﻿", "").trim().split("\r\n");
    expect(lines[0]).toBe(
      'Learner,Grade,Joined,Last active,Answers (7 days),Correct (7 days),Accuracy % (7 days),XP (7 days),Concepts practised,Concepts mastered,"Place, value (%)",\'=Sum (%)',
    );
    expect(lines[1]).toBe("Asha,4,2026-11-01,2026-11-18,4,3,75,40,2,1,96,20");
    expect(lines[2]).toBe('"Ravi, Jr",4,2026-11-02,,0,0,,0,1,0,,30');
  });
});

describe("parent week", () => {
  const now = Date.UTC(2026, 10, 19, 6);
  const day = 86_400_000;
  const att = (i: number, at: number, correct: boolean, conceptId = "c1"): LocalAttempt =>
    ({
      id: `0000000${i}`,
      profileId: "p",
      questionId: `q${i}`,
      conceptId,
      context: "practice",
      correct,
      response: {},
      answeredAt: at,
    }) as LocalAttempt;

  it("summarises the device log for the last 7 days", () => {
    const attempts = [
      att(1, now - 10 * day, true),
      att(2, now - 2 * day, true),
      att(3, now - 1 * day, false),
      att(4, now - 1 * day + 60 * 60_000, true),
    ];
    const xp: LocalXpEvent[] = [
      { id: "x1", profileId: "p", reason: "lesson", amount: 20, at: now - day },
      { id: "x2", profileId: "p", reason: "lesson", amount: 20, at: now - 9 * day },
      { id: "x3", profileId: "p", reason: "streak", amount: 5, at: now - day },
    ];
    const states = replay(attempts.map(toEngineAttempt));
    const w = weekFromDevice(attempts, xp, states, now);
    expect(w).toMatchObject({ answered: 3, correct: 2, xp: 25, lessons: 1, activeDays: 2 });
    expect(weekHeadline(w)).toEqual({ key: "headlineGood", values: { days: 2, pct: 67 } });
  });

  it("maps the server row and handles a quiet week", () => {
    const w = weekFromServer({
      active_days: 0,
      answered: 0,
      correct: 0,
      xp: 0,
      lessons: 0,
      concepts_mastered: 2,
      mastered_ids: null,
      weak_ids: ["c2"],
    });
    expect(w.weakIds).toEqual(["c2"]);
    expect(w.masteredIds).toEqual([]);
    expect(weekHeadline(w).key).toBe("headlineRest");
    expect(weekHeadline({ ...w, answered: 10, correct: 9, activeDays: 6 })).toEqual({
      key: "headlineGreat",
      values: { days: 6, pct: 90 },
    });
  });
});
