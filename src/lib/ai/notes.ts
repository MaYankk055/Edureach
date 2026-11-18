import type { SummaryBody } from "@/lib/content/schemas";
import type { PackConcept } from "@/lib/content/types";

/**
 * Chapter notes built on the device from reviewed lessons (FR-AI-5 offline fallback): objectives
 * and tips become key points, key words the glossary, worked examples and key words flashcards.
 */
export function notesFromLessons(concepts: PackConcept[]): SummaryBody {
  const strip = (s: string) => s.replace(/\*\*/g, "");
  const key_points = concepts.flatMap((c) => [
    ...c.lesson.body.objectives,
    ...c.lesson.body.blocks
      .filter((b) => b.type === "tip")
      .map((b) => strip((b as { text: string }).text)),
  ]);
  const glossary = concepts.flatMap((c) => c.lesson.body.key_terms);
  const flashcards = concepts.flatMap((c) => [
    ...c.lesson.body.blocks
      .filter((b) => b.type === "example")
      .map((b) => {
        const e = b as { problem: string; answer: string };
        return { front: strip(e.problem), back: strip(e.answer) };
      }),
    ...c.lesson.body.key_terms.map((k) => ({ front: k.term, back: k.meaning })),
  ]);
  return {
    key_points: key_points.slice(0, 12),
    glossary: glossary.slice(0, 12),
    flashcards: flashcards.slice(0, 12),
  };
}

/** Shrinks a photo to at most `max` pixels on its long side as JPEG (saves data on 2G/3G). */
export async function compressPhoto(file: Blob, max = 1280, quality = 0.8): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}
