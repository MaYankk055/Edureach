import { describe, expect, it } from "vitest";
import type { PackConcept } from "@/lib/content/types";
import { notesFromLessons } from "./notes";

const concept = (slug: string): PackConcept => ({
  slug,
  id: slug,
  lesson: {
    id: `${slug}-l`,
    machineTranslated: false,
    reviewedBy: null,
    reviewedOn: null,
    body: {
      objectives: [`Learn ${slug}`],
      blocks: [
        { type: "tip", text: "Remember **this**." },
        { type: "example", problem: "What is **2 + 2**?", steps: ["Add."], answer: "4" },
      ],
      key_terms: [{ term: "sum", meaning: "the answer to an addition" }],
    },
  },
  questions: [],
});

describe("notesFromLessons", () => {
  it("turns objectives and tips into key points, key words into a glossary, examples into flashcards", () => {
    const notes = notesFromLessons([concept("a"), concept("b")]);
    expect(notes.key_points).toEqual(["Learn a", "Remember this.", "Learn b", "Remember this."]);
    expect(notes.glossary).toHaveLength(2);
    expect(notes.flashcards[0]).toEqual({ front: "What is 2 + 2?", back: "4" });
    expect(notes.flashcards).toContainEqual({ front: "sum", back: "the answer to an addition" });
  });

  it("caps each list at 12 items", () => {
    const notes = notesFromLessons(Array.from({ length: 10 }, (_, i) => concept(`c${i}`)));
    expect(notes.key_points).toHaveLength(12);
    expect(notes.flashcards).toHaveLength(12);
  });
});
