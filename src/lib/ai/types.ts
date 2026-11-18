import type { Locale } from "@/lib/i18n/config";

/** The AI tools (FR-AI-1…5). Values match `public.chats.tool`. */
export const AI_TOOLS = ["tutor", "homework", "quiz", "summary", "photo"] as const;
export type AiTool = (typeof AI_TOOLS)[number];

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface ProviderImage {
  mediaType: "image/jpeg" | "image/png" | "image/webp";
  base64: string;
}

export interface ProviderRequest {
  system: string;
  messages: ChatTurn[];
  image?: ProviderImage;
  /** Ask for a JSON object (quiz, notes). */
  json?: boolean;
  maxTokens: number;
  /** Which tool is calling; the mock provider uses it to shape its replies. */
  tool: AiTool;
  lang: Locale;
}

export interface ProviderResult {
  text: string;
  model: string;
  tokensIn: number | null;
  tokensOut: number | null;
  /** The provider's own safety system declined. */
  refused: boolean;
}

export interface LlmProvider {
  readonly name: "mock" | "gemini" | "anthropic";
  generate(req: ProviderRequest): Promise<ProviderResult>;
}

/** A passage from a published lesson, used to ground answers and shown as a citation. */
export interface Citation {
  n: number;
  conceptSlug: string;
  title: string;
  text: string;
}
