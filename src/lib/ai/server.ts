import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Catalog, ChapterPack } from "@/lib/content/types";
import { parseServerEnv, type ServerEnv } from "@/lib/env";
import type { Locale } from "@/lib/i18n/config";
import { uuidv7 } from "@/lib/ids";
import { errorName, log } from "@/lib/log";
import type { AiDeps, AuthCheck, ChatStore, Retriever } from "./handler";
import { MemoryLimiter, PostgresLimiter, type UsageLimiter } from "./limits";
import { providerFromEnv } from "./providers";
import { buildIndex, passagesFrom, retrieve } from "./retrieve";

/**
 * Builds the handler's dependencies from the server environment. Secrets (service key, AI keys)
 * are only read here, in server code (`server-only` makes importing this from the browser fail).
 */

let env: ServerEnv | null = null;
let memoryLimiter: MemoryLimiter | null = null;

function serverEnv(): ServerEnv {
  env ??= parseServerEnv(process.env);
  return env;
}

function supabaseUrl() {
  return process.env.NEXT_PUBLIC_SUPABASE_URL ?? null;
}

let service: SupabaseClient | null | undefined;
export function serviceClient(): SupabaseClient | null {
  if (service !== undefined) return service;
  const url = supabaseUrl();
  const key = serverEnv().SUPABASE_SERVICE_ROLE_KEY;
  service = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
  return service;
}

export const authCheck: AuthCheck = {
  async learner(token, profileId) {
    const url = supabaseUrl();
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const db = serviceClient();
    if (!url || !anon || !db) return { ok: false, status: 403, error: "AI help needs an account" };
    if (!token) return { ok: false, status: 401, error: "sign in to use AI help" };
    const { data: user, error } = await createClient(url, anon, {
      auth: { persistSession: false },
    }).auth.getUser(token);
    if (error || !user.user)
      return { ok: false, status: 401, error: "session expired; sign in again" };
    const { data: profile } = await db
      .from("profiles")
      .select("id, account_id, consent_status, grade_level")
      .eq("id", profileId)
      .maybeSingle();
    if (!profile || profile.account_id !== user.user.id)
      return { ok: false, status: 403, error: "not your profile" };
    if (profile.consent_status !== "granted")
      return { ok: false, status: 403, error: "a parent or guardian must agree first" };
    return {
      ok: true,
      learner: {
        profileId,
        grade: profile.grade_level && profile.grade_level > 0 ? profile.grade_level : 1,
      },
    };
  },
};

const chatStore: ChatStore = {
  async save(input) {
    const db = serviceClient();
    if (!db) throw new Error("no database");
    let chatId = input.chatId;
    if (chatId) {
      const { data } = await db
        .from("chats")
        .select("id")
        .eq("id", chatId)
        .eq("profile_id", input.profileId)
        .maybeSingle();
      if (!data) chatId = null;
    }
    if (!chatId) {
      chatId = uuidv7();
      const { error } = await db.from("chats").insert({
        id: chatId,
        profile_id: input.profileId,
        tool: input.tool,
        title: input.question.slice(0, 120),
      });
      if (error) throw new Error(`chats: ${error.message}`);
    }
    const messageId = uuidv7();
    const { error } = await db.from("messages").insert([
      // Rows in one insert must carry the same columns: PostgREST fills a column missing from
      // one row with NULL (not its default), and citations is NOT NULL. That rejected every save.
      {
        id: uuidv7(),
        chat_id: chatId,
        role: "user",
        content_redacted: input.question,
        citations: [],
        model: null,
        tokens_in: null,
        tokens_out: null,
      },
      {
        id: messageId,
        chat_id: chatId,
        role: "assistant",
        content_redacted: input.answer,
        citations: input.citations,
        model: input.model,
        tokens_in: input.tokensIn,
        tokens_out: input.tokensOut,
      },
    ]);
    if (error) throw new Error(`messages: ${error.message}`);
    return { chatId, messageId };
  },
};

/** Retrieval over the deployed packs (published lessons only), cached per catalog version. */
function packRetriever(origin: string): Retriever {
  return {
    async search(query, lang, grade) {
      const index = await indexFor(origin, lang, grade);
      return index ? retrieve(index, query, 4) : [];
    },
  };
}

const indexes = new Map<string, Promise<ReturnType<typeof buildIndex> | null>>();
async function indexFor(origin: string, lang: Locale, grade: number) {
  const catalog = (await (
    await fetch(`${origin}/content/catalog.json`, { cache: "no-store" })
  ).json()) as Catalog;
  const key = `${catalog.version}:${lang}:${grade}`;
  if (!indexes.has(key)) {
    if (indexes.size > 50) indexes.clear();
    indexes.set(
      key,
      (async () => {
        const subjects = catalog.subjects.filter((s) => s.grade === grade);
        const chapters = subjects
          .flatMap((s) => s.chapters)
          .filter((c) => c.concepts.some((k) => k.published.includes(lang)));
        const packs = (
          await Promise.all(
            chapters.map(async (c) => {
              const r = await fetch(
                `${origin}/content/chapters/${c.key}.${lang}.json?v=${catalog.version}`,
              );
              return r.ok ? ((await r.json()) as ChapterPack) : null;
            }),
          )
        ).filter((p): p is ChapterPack => !!p);
        if (!packs.length) return null;
        const titles = new Map(
          chapters.flatMap((c) =>
            c.concepts.map((k) => [k.slug, k.title[lang] ?? k.title.en] as const),
          ),
        );
        return buildIndex(passagesFrom(packs, (slug) => titles.get(slug) ?? slug));
      })(),
    );
  }
  return indexes.get(key)!;
}

function limiter(e: ServerEnv): UsageLimiter {
  const db = serviceClient();
  const kind = e.AI_LIMITER ?? (db ? "postgres" : "memory");
  if (kind === "postgres" && db) return new PostgresLimiter(db);
  memoryLimiter ??= new MemoryLimiter();
  return memoryLimiter;
}

export function aiDeps(origin: string): AiDeps {
  const e = serverEnv();
  return {
    auth: authCheck,
    limiter: limiter(e),
    provider: providerFromEnv(e),
    retriever: packRetriever(origin),
    store: chatStore,
    dailyLimit: e.AI_DAILY_LIMIT,
    onSaveError: (err) => log("error", "ai.save", { error: errorName(err) }),
  };
}

/** Today's usage for the meter, after the same ownership check. */
export async function usageFor(token: string | null, profileId: string) {
  const auth = await authCheck.learner(token, profileId);
  if (!auth.ok) return auth;
  const e = serverEnv();
  return { ok: true as const, used: await limiter(e).peek(profileId), limit: e.AI_DAILY_LIMIT };
}
