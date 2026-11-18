import { describe, expect, it } from "vitest";
import {
  findConcept,
  gradesWithContent,
  nextConcept,
  pickLessonLang,
  subjectCounts,
  subjectsForGrade,
  tr,
} from "./catalog";
import type { Catalog, CatalogConcept } from "./types";

const concept = (slug: string, published: CatalogConcept["published"]): CatalogConcept => ({
  slug,
  id: slug,
  title: { en: slug, hi: `hi-${slug}`, gu: `gu-${slug}` },
  estMinutes: 5,
  prerequisites: [],
  published,
});

const catalog: Catalog = {
  version: "t",
  sources: {},
  subjects: [
    {
      key: "cbse-6-science",
      id: "s2",
      board: "CBSE",
      grade: 6,
      code: "science",
      name: { en: "Science", hi: "विज्ञान", gu: "વિજ્ઞાન" },
      sort: 2,
      chapters: [],
    },
    {
      key: "cbse-6-maths",
      id: "s1",
      board: "CBSE",
      grade: 6,
      code: "maths",
      name: { en: "Maths", hi: "गणित", gu: "ગણિત" },
      sort: 1,
      chapters: [
        {
          key: "ch1",
          id: "c1",
          number: 1,
          title: { en: "A", hi: "A", gu: "A" },
          ncertRef: null,
          source: "x",
          packBytes: {},
          concepts: [concept("a", ["en", "hi"]), concept("b", [])],
        },
        {
          key: "ch2",
          id: "c2",
          number: 2,
          title: { en: "B", hi: "B", gu: "B" },
          ncertRef: null,
          source: "x",
          packBytes: {},
          concepts: [concept("c", ["gu"])],
        },
      ],
    },
    {
      key: "cbse-7-maths",
      id: "s3",
      board: "CBSE",
      grade: 7,
      code: "maths",
      name: { en: "Maths", hi: "गणित", gu: "ગણિત" },
      sort: 1,
      chapters: [],
    },
  ],
};

describe("catalog helpers", () => {
  it("lists a grade's subjects in display order", () => {
    expect(subjectsForGrade(catalog, 6).map((s) => s.code)).toEqual(["maths", "science"]);
    expect(subjectsForGrade(catalog, 9)).toEqual([]);
  });

  it("knows which grades have content", () => {
    expect(gradesWithContent(catalog)).toEqual([6]);
  });

  it("finds a concept and the next one across chapters", () => {
    expect(findConcept(catalog, "c")?.chapter.key).toBe("ch2");
    expect(findConcept(catalog, "zzz")).toBeNull();
    expect(nextConcept(catalog, "a")?.slug).toBe("b");
    expect(nextConcept(catalog, "b")?.slug).toBe("c");
    expect(nextConcept(catalog, "c")).toBeNull();
  });

  it("picks the lesson language: requested, learner's, English, then any", () => {
    const a = findConcept(catalog, "a")!.concept;
    expect(pickLessonLang(a, "hi")).toBe("hi");
    expect(pickLessonLang(a, "gu")).toBe("en");
    expect(pickLessonLang(a, "hi", "en")).toBe("en");
    expect(pickLessonLang(a, "hi", "gu")).toBe("hi");
    expect(pickLessonLang(findConcept(catalog, "c")!.concept, "hi")).toBe("gu");
    expect(pickLessonLang(findConcept(catalog, "b")!.concept, "en")).toBeNull();
  });

  it("counts published lessons per language", () => {
    const maths = catalog.subjects[1];
    expect(subjectCounts(maths, "en")).toEqual({ concepts: 3, published: 1 });
    expect(subjectCounts(maths, "gu")).toEqual({ concepts: 3, published: 1 });
  });

  it("translates with an English fallback", () => {
    expect(tr({ en: "Maths", hi: "गणित" }, "hi")).toBe("गणित");
    expect(tr({ en: "Maths" }, "gu")).toBe("Maths");
  });
});
