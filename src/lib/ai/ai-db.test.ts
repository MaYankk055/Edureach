import type Anthropic from "@anthropic-ai/sdk";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { contentDatabase } from "@/lib/content/pipeline/coverage";
import { AnthropicProvider, DEFAULT_CLAUDE_MODEL } from "./providers/anthropic";

describe("anthropic provider", () => {
  it("uses the default model, fallbacks and an image block, and reads refusals", async () => {
    const calls: Record<string, unknown>[] = [];
    let stop = "end_turn";
    const client = {
      beta: {
        messages: {
          create: async (params: Record<string, unknown>) => {
            calls.push(params);
            return {
              model: params.model,
              stop_reason: stop,
              content: [
                { type: "thinking", thinking: "" },
                { type: "text", text: "Hello [1]" },
              ],
              usage: { input_tokens: 10, output_tokens: 3 },
            };
          },
        },
      },
    } as unknown as Anthropic;
    const p = new AnthropicProvider("key", undefined, client);
    const r = await p.generate({
      system: "SYS",
      messages: [{ role: "user", content: "What is this?" }],
      image: { mediaType: "image/jpeg", base64: "AAAA" },
      maxTokens: 600,
      tool: "photo",
      lang: "en",
    });
    expect(r).toEqual({
      text: "Hello [1]",
      model: DEFAULT_CLAUDE_MODEL,
      tokensIn: 10,
      tokensOut: 3,
      refused: false,
    });
    expect(calls[0]).toMatchObject({
      model: "claude-opus-5-5",
      fallbacks: "default",
      betas: ["server-side-fallback-2026-07-01"],
      system: "SYS",
    });
    const content = (calls[0].messages as { content: { type: string }[] }[])[0].content;
    expect(content.map((b) => b.type)).toEqual(["image", "text"]);
    stop = "refusal";
    const refused = await p.generate({
      system: "",
      messages: [{ role: "user", content: "x" }],
      maxTokens: 10,
      tool: "tutor",
      lang: "en",
    });
    expect(refused).toMatchObject({ refused: true, text: "" });
  });
});

describe("ai_usage_take (Postgres)", () => {
  let db: PGlite;
  const P = "10000000-0000-0000-0000-0000000000a9";

  beforeAll(async () => {
    db = await contentDatabase(process.cwd(), null);
    await db.exec(
      `insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a9', 'p@example.test')`,
    );
    await db.exec(`insert into public.profiles (id, account_id, nickname, consent_status)
                   values ('${P}', '00000000-0000-0000-0000-0000000000a9', 'Asha', 'granted')`);
  }, 60_000);
  afterAll(async () => db?.close());

  const take = async (limit: number) =>
    (
      await db.query<{ allowed: boolean; used: number; ai_limit: number }>(
        `select * from public.ai_usage_take($1, $2)`,
        [P, limit],
      )
    ).rows[0];

  it("counts up to the limit, then refuses without counting", async () => {
    expect(await take(2)).toEqual({ allowed: true, used: 1, ai_limit: 2 });
    expect(await take(2)).toEqual({ allowed: true, used: 2, ai_limit: 2 });
    expect(await take(2)).toEqual({ allowed: false, used: 2, ai_limit: 2 });
    expect(
      (await db.query<{ n: number }>(`select public.ai_usage_peek($1) as n`, [P])).rows[0].n,
    ).toBe(2);
  });

  it("refuses a zero limit on the first request of the day", async () => {
    await db.exec(`delete from public.usage_limits`);
    expect(await take(0)).toEqual({ allowed: false, used: 0, ai_limit: 0 });
  });

  it("is not callable by learners or guests", async () => {
    await db.exec("set role anon");
    await expect(db.query(`select * from public.ai_usage_take($1, 30)`, [P])).rejects.toThrow(
      /permission denied/,
    );
    await db.exec("reset role");
    await db.exec("set role authenticated");
    await expect(db.query(`select public.ai_usage_peek($1)`, [P])).rejects.toThrow(
      /permission denied/,
    );
    await db.exec("reset role");
  });
});
