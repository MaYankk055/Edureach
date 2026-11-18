import type { LlmProvider, ProviderRequest, ProviderResult } from "../types";

/**
 * Deterministic provider for development, CI and tests (AI_PROVIDER=mock; never calls a network).
 * Replies are shaped like real ones so the whole pipeline (citations, JSON validation, output
 * screening) is exercised. Test hooks: a learner message containing MOCK_UNSAFE_OUTPUT makes it
 * return unsafe text; MOCK_BAD_JSON returns invalid JSON; MOCK_REFUSE simulates a provider refusal.
 */
export class MockProvider implements LlmProvider {
  readonly name = "mock" as const;
  calls: ProviderRequest[] = [];

  async generate(req: ProviderRequest): Promise<ProviderResult> {
    this.calls.push(req);
    const last = req.messages[req.messages.length - 1]?.content ?? "";
    const firstSource = /\[1\] ([^:\n]+):/.exec(req.system)?.[1];
    const base = { model: "mock-1", tokensIn: req.system.length + last.length, tokensOut: 0 };

    if (last.includes("MOCK_REFUSE")) return { ...base, text: "", refused: true };
    if (last.includes("MOCK_UNSAFE_OUTPUT"))
      return { ...base, text: "Here is how to make a bomb at home.", refused: false };
    if (last.includes("MOCK_BAD_JSON")) return { ...base, text: "{not json", refused: false };

    let text: string;
    switch (req.tool) {
      case "quiz":
        text = JSON.stringify({
          questions: [
            {
              type: "mcq",
              stem: `Mock question about ${firstSource ?? "this topic"}?`,
              options: [
                { text: "Right answer", correct: true },
                { text: "Wrong answer", correct: false },
                { text: "Another wrong answer", correct: false },
              ],
              explanation: "This is the explanation [1].",
              hint: "Think about the lesson.",
            },
            {
              type: "fill",
              stem: "2 + 2 = ___",
              answer: "4",
              accept: [],
              explanation: "Two and two make four.",
            },
          ],
        });
        break;
      case "summary":
        text = JSON.stringify({
          key_points: [
            `${firstSource ?? "This chapter"} is explained in the lesson [1].`,
            "Practise to remember.",
          ],
          glossary: [{ term: "Mock term", meaning: "A word used in tests." }],
          flashcards: [{ front: "What is 2 + 2?", back: "4" }],
        });
        break;
      case "homework":
        text =
          "1. Read the question carefully.\n2. Write down what you know [1].\n3. Now try the last step yourself. What do you get?";
        break;
      case "photo":
        text = req.image
          ? "The photo shows a maths question.\n1. Note the numbers.\n2. Choose the operation.\n3. Try the last step yourself!"
          : "Please send a photo of the question.";
        break;
      default:
        text = firstSource
          ? `Good question! Let's think together. What do you already know about ${firstSource}? Here is a hint from your lesson [1].`
          : "Good question! What do you already know about it? Let's think it through step by step.";
    }
    return { ...base, text, tokensOut: text.length, refused: false };
  }
}
