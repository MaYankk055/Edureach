import type { BadgeRule } from "./rewards";

/**
 * Badge definitions. Must match `public.badges` (supabase/seed.sql); a test checks that.
 * Names are shown in the learner's language.
 */
export const BADGES: {
  code: string;
  name: { en: string; hi: string; gu: string };
  rule: BadgeRule;
}[] = [
  {
    code: "first_lesson",
    name: { en: "First Lesson", hi: "पहला पाठ", gu: "પહેલો પાઠ" },
    rule: { type: "lessons_completed", gte: 1 },
  },
  {
    code: "found_my_level",
    name: { en: "Found My Level", hi: "अपना स्तर जाना", gu: "મારું સ્તર જાણ્યું" },
    rule: { type: "placement_done", gte: 1 },
  },
  {
    code: "first_mastery",
    name: { en: "First Mastery", hi: "पहली महारत", gu: "પહેલી નિપુણતા" },
    rule: { type: "concepts_mastered", gte: 1 },
  },
  {
    code: "streak_7",
    name: { en: "7-Day Streak", hi: "7 दिन लगातार", gu: "7 દિવસ સતત" },
    rule: { type: "streak_days", gte: 7 },
  },
  {
    code: "right_50",
    name: { en: "50 Right Answers", hi: "50 सही उत्तर", gu: "50 સાચા જવાબ" },
    rule: { type: "questions_correct", gte: 50 },
  },
  {
    code: "maths_explorer",
    name: { en: "Maths Explorer", hi: "गणित खोजी", gu: "ગણિત શોધક" },
    rule: { type: "subject_concepts_mastered", subject: "maths", gte: 5 },
  },
];
