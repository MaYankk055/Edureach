"use client";

import { Fragment, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  BookOpen,
  Flag,
  Mic,
  MessagesSquare,
  Plus,
  SendHorizontal,
  ThumbsDown,
  ThumbsUp,
  WifiOff,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { ListenButton } from "@/components/content/listen-button";
import { Button } from "@/components/ui/button";
import { aiMode, callAi, sendFeedback, type AiMode } from "@/lib/ai/client";
import type { Passage } from "@/lib/ai/retrieve";
import type { Citation } from "@/lib/ai/types";
import { useLocalIndex } from "@/lib/ai/use-local-index";
import type { LocalProfile } from "@/lib/db";
import { SPEECH_LANG, type Locale } from "@/lib/i18n/config";
import { getSupabase } from "@/lib/supabase/client";
import { useOnline } from "@/lib/use-online";
import { cn } from "@/lib/utils";
import { useApp } from "@/stores/app";
import { plainMath } from "@/lib/ai/math-text";

interface Turn {
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
  messageId?: string;
  /** Answered on the device from lesson passages, not by the AI. */
  local?: boolean;
  refusal?: boolean;
  /** Offline answer waiting for the lesson packs to load; holds the question to search. */
  pendingQuestion?: string;
}

/** Longest earlier turn sent back as context; the server cuts history to this too. */
const HISTORY_CHARS = 2000;

interface ChatSummary {
  id: string;
  title: string | null;
  started_at: string;
}

/** Answers from the learner's own lessons when AI help isn't available (FR-AI-1/2 fallback). */
function localAnswer(
  index: ReturnType<typeof useLocalIndex>["index"],
  question: string,
  tool: "tutor" | "homework",
): Citation[] {
  if (!index) return [];
  const hits = index.search(question).map((r) => r as unknown as Passage & { score: number });
  // Homework: worked examples first (FR-AI-2 offline: "matching worked examples").
  const ordered =
    tool === "homework"
      ? [...hits.filter((h) => h.kind === "example"), ...hits.filter((h) => h.kind !== "example")]
      : hits;
  return ordered.slice(0, 3).map((h, i) => ({
    n: i + 1,
    conceptSlug: h.conceptSlug,
    title: h.title,
    text: h.text.slice(0, 400),
  }));
}

/** Text with [n] markers turned into links to the cited lessons. */
/**
 * AI text with light formatting: **bold**, "* " / "- " bullets and "#" headings become plain
 * readable text, and [n] markers become links to the cited lessons. Nothing else is parsed.
 */
export function AiText({ text, citations }: { text: string; citations: Citation[] }) {
  // plainMath also cleans answers saved before the server started converting LaTeX.
  const lines = plainMath(text)
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => l.replace(/^\s*#{1,6}\s+/, "").replace(/^\s*[*-]\s+/, "• "));
  return (
    <>
      {lines.map((line, li) => (
        <Fragment key={li}>
          {li > 0 ? "\n" : null}
          {line.split(/(\*\*[^*]+\*\*|\[\d+\])/g).map((p, i) => {
            if (p.startsWith("**") && p.endsWith("**") && p.length > 4)
              return <strong key={i}>{p.slice(2, -2)}</strong>;
            const m = /^\[(\d+)\]$/.exec(p);
            const c = m ? citations.find((x) => x.n === Number(m[1])) : undefined;
            return c ? (
              <Link
                key={i}
                href={`/lesson?c=${c.conceptSlug}`}
                className="bg-primary-soft text-primary-strong mx-0.5 rounded px-1 text-sm font-bold"
                aria-label={c.title}
              >
                {p}
              </Link>
            ) : (
              <Fragment key={i}>{p.replace(/\*\*/g, "")}</Fragment>
            );
          })}
        </Fragment>
      ))}
    </>
  );
}

type Recognition = {
  lang: string;
  interimResults: boolean;
  onresult: (e: { results: { 0: { transcript: string } }[] }) => void;
  onend: () => void;
  start: () => void;
};
const noopSubscribe = () => () => {};
function speechRecognition(): (new () => Recognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function Chat({
  tool,
  profile,
  title,
}: {
  tool: "tutor" | "homework";
  profile: LocalProfile;
  title: string;
}) {
  const t = useTranslations("ai");
  const online = useOnline();
  const signedIn = !!useApp((s) => s.session);
  const mode: AiMode = aiMode(profile, online, signedIn);
  const local = useLocalIndex(profile);
  const lang: Locale = profile.lang;
  const [turns, setTurns] = useState<Turn[]>([]);
  const [chatId, setChatId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [answerWanted, setAnswerWanted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [limitHit, setLimitHit] = useState(false);
  const [history, setHistory] = useState<ChatSummary[]>([]);
  const [listening, setListening] = useState(false);
  const canListen = useSyncExternalStore(
    noopSubscribe,
    () => !!speechRecognition(),
    () => false,
  );
  const end = useRef<HTMLDivElement>(null);

  // Past conversations (signed-in learners; RLS returns only this account's chats).
  useEffect(() => {
    const sb = getSupabase();
    if (mode !== "online" || !sb) return;
    let alive = true;
    sb.from("chats")
      .select("id, title, started_at")
      .eq("profile_id", profile.id)
      .eq("tool", tool)
      .order("started_at", { ascending: false })
      .limit(30)
      .then(({ data }) => alive && setHistory((data as ChatSummary[]) ?? []));
    return () => {
      alive = false;
    };
  }, [mode, profile.id, tool, chatId]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [turns.length]);

  // Answer questions asked while the lessons were still loading.
  const index = local.index;
  const indexDone = !local.loading;
  useEffect(() => {
    if (!indexDone || !turns.some((x) => x.pendingQuestion)) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- resolves a placeholder once
    setTurns((all) =>
      all.map((x) => {
        if (!x.pendingQuestion) return x;
        const hits = localAnswer(index, x.pendingQuestion, tool);
        // Keep any reason shown before the placeholder ("The AI helper couldn't answer…").
        const reason = x.content.slice(0, -t("loadingLessons").length);
        return {
          role: "assistant",
          content: reason + (hits.length ? t("localIntro") : t("localNone")),
          citations: hits,
          local: true,
        };
      }),
    );
  }, [index, indexDone, turns, tool, t]);

  const openChat = async (id: string) => {
    const sb = getSupabase();
    if (!sb) return;
    const { data } = await sb
      .from("messages")
      .select("id, role, content_redacted, citations")
      .eq("chat_id", id)
      .order("created_at", { ascending: true });
    setChatId(id);
    setTurns(
      (
        (data as {
          id: string;
          role: Turn["role"];
          content_redacted: string;
          citations: Citation[];
        }[]) ?? []
      ).map((m) => ({
        role: m.role,
        content: m.content_redacted,
        citations: m.citations,
        messageId: m.role === "assistant" ? m.id : undefined,
      })),
    );
  };

  const newChat = () => {
    setTurns([]);
    setChatId(null);
    setLimitHit(false);
  };

  const send = async () => {
    const question = draft.trim();
    if (!question || busy) return;
    setDraft("");
    const next: Turn[] = [...turns, { role: "user", content: question }];
    setTurns(next);
    const offline = (): Turn => {
      // Lessons still downloading: say so and answer once they arrive (effect below), instead
      // of telling the learner the lesson doesn't exist.
      if (!local.index && local.loading)
        return {
          role: "assistant",
          content: t("loadingLessons"),
          local: true,
          pendingQuestion: question,
        };
      const hits = localAnswer(local.index, question, tool);
      return {
        role: "assistant",
        content: hits.length ? t("localIntro") : t("localNone"),
        citations: hits,
        local: true,
      };
    };
    if (mode !== "online" || limitHit) {
      setTurns([...next, offline()]);
      return;
    }
    setBusy(true);
    const res = await callAi({
      tool,
      profileId: profile.id,
      lang,
      chatId,
      messages: next
        .filter((x) => !x.local && !x.refusal)
        .slice(-8)
        .map((x, i, all) => ({
          role: x.role,
          content: i === all.length - 1 ? x.content : x.content.slice(0, HISTORY_CHARS),
        })),
      answerWanted: tool === "homework" ? answerWanted : undefined,
    });
    setBusy(false);
    if (res.kind === "answer") {
      setChatId(res.chatId);
      setTurns([
        ...next,
        {
          role: "assistant",
          content: res.text,
          citations: res.citations,
          messageId: res.messageId,
        },
      ]);
    } else if (res.kind === "refusal") {
      setTurns([...next, { role: "assistant", content: res.text, refusal: true }]);
    } else {
      if (res.status === 429) setLimitHit(true);
      const reason =
        res.status === 429 ? t("limitReached") : res.status === 0 ? t("offlineNow") : t("aiError");
      const fallback = offline();
      setTurns([...next, { ...fallback, content: `${reason} ${fallback.content}` }]);
    }
  };

  const listen = () => {
    const Ctor = speechRecognition();
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = SPEECH_LANG[lang];
    r.interimResults = false;
    r.onresult = (e) => setDraft((d) => `${d} ${e.results[0][0].transcript}`.trim());
    r.onend = () => setListening(false);
    setListening(true);
    r.start();
  };

  const banner =
    mode === "offline"
      ? t("modeOffline")
      : mode === "guest"
        ? t("modeGuest")
        : mode === "consent"
          ? t("modeConsent")
          : limitHit
            ? t("limitReached")
            : null;

  // Group history by day.
  const days = new Map<string, ChatSummary[]>();
  for (const c of history) {
    const d = new Date(c.started_at).toLocaleDateString(lang === "en" ? "en-IN" : `${lang}-IN`, {
      day: "numeric",
      month: "short",
      timeZone: "Asia/Kolkata",
    });
    days.set(d, [...(days.get(d) ?? []), c]);
  }

  return (
    <div className="flex flex-1">
      <section
        aria-label={title}
        className="border-line bg-wash hidden w-[300px] shrink-0 flex-col gap-3 border-r-[1.5px] p-4 lg:flex"
      >
        <Button block onClick={newChat}>
          <Plus aria-hidden />
          {t("newQuestion")}
        </Button>
        {history.length ? (
          <nav aria-label={t("history")} className="flex flex-col gap-3 overflow-y-auto">
            {[...days.entries()].map(([day, chats]) => (
              <div key={day}>
                <h3 className="text-muted mb-1 text-xs font-bold uppercase">{day}</h3>
                <ul className="flex flex-col gap-1">
                  {chats.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => void openChat(c.id)}
                        aria-current={c.id === chatId}
                        className={cn(
                          "w-full truncate rounded-lg px-2.5 py-2 text-left text-sm",
                          c.id === chatId ? "bg-primary-soft font-bold" : "hover:bg-card",
                        )}
                      >
                        {c.title ?? "…"}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        ) : (
          <div className="text-muted flex flex-1 flex-col items-center justify-center gap-3 px-4 text-center text-sm">
            <MessagesSquare aria-hidden className="size-10 opacity-60" />
            {t("historyEmpty")}
          </div>
        )}
      </section>

      <div className="mx-auto flex w-full max-w-[820px] flex-1 flex-col gap-4 px-3.5 py-5 lg:px-8">
        <header className="flex items-start justify-between gap-2">
          <div>
            <h1 className="font-display text-[28px] leading-tight font-bold lg:text-[34px]">
              {title}
            </h1>
            <p className="text-muted">{tool === "homework" ? t("homeworkLead") : t("tutorLead")}</p>
          </div>
          {turns.length ? (
            <Button variant="ghost" size="sm" onClick={newChat} className="lg:hidden">
              <Plus aria-hidden />
              {t("newQuestion")}
            </Button>
          ) : null}
        </header>

        {banner ? (
          <p
            role="status"
            className="bg-accent-soft text-accent-ink flex gap-2 rounded-xl p-3 text-sm font-semibold"
          >
            <WifiOff aria-hidden className="size-5 shrink-0" />
            <span>
              {banner}
              {mode === "guest" ? (
                <>
                  {" "}
                  <Link href="/login" className="underline">
                    {t("signIn")}
                  </Link>
                </>
              ) : null}
            </span>
          </p>
        ) : null}

        <ol aria-live="polite" className="flex flex-1 flex-col gap-3">
          {turns.map((turn, i) => (
            <li
              key={i}
              className={cn("flex", turn.role === "user" ? "justify-end" : "justify-start")}
            >
              <div
                lang={lang}
                className={cn(
                  "max-w-[88%] rounded-2xl px-4 py-3 text-[16px] leading-relaxed whitespace-pre-line",
                  turn.role === "user"
                    ? "bg-primary text-on-solid"
                    : turn.refusal
                      ? "bg-accent-soft border-accent/40 border-[1.5px]"
                      : "bg-card border-line border-[1.5px]",
                )}
              >
                <span className="sr-only">{turn.role === "user" ? t("you") : t("helper")}: </span>
                {turn.role === "assistant" && !turn.local ? (
                  <AiText text={turn.content} citations={turn.citations ?? []} />
                ) : (
                  turn.content
                )}
                {turn.local && turn.citations?.length ? (
                  <ul className="mt-2 flex flex-col gap-2">
                    {turn.citations.map((c) => (
                      <li key={c.n} className="bg-wash rounded-xl p-3">
                        <Link
                          href={`/lesson?c=${c.conceptSlug}`}
                          className="text-primary-strong inline-flex items-center gap-1.5 font-bold underline"
                        >
                          <BookOpen aria-hidden className="size-4" />
                          {c.title}
                        </Link>
                        <p className="mt-1 text-[15px]">{c.text}</p>
                      </li>
                    ))}
                    <li className="text-muted text-sm">{t("localHint")}</li>
                  </ul>
                ) : null}
                {turn.role === "assistant" && !turn.local ? (
                  <div className="mt-2 flex flex-wrap items-center gap-1">
                    <ListenButton
                      text={turn.content.replace(/\[\d+\]|\*\*|^#+\s/gm, "")}
                      lang={lang}
                    />
                    {turn.messageId ? (
                      <Feedback profileId={profile.id} messageId={turn.messageId} />
                    ) : null}
                  </div>
                ) : null}
              </div>
            </li>
          ))}
          {busy ? (
            <li role="status" className="text-muted text-sm">
              {t("thinking")}
            </li>
          ) : null}
        </ol>
        <div ref={end} />

        <form
          className="focus-field bg-card border-line sticky bottom-[76px] flex flex-col gap-2 rounded-2xl border-[1.5px] p-2.5 lg:bottom-4"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <label htmlFor={`${tool}-input`} className="sr-only">
            {t("askLabel")}
          </label>
          <textarea
            id={`${tool}-input`}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
            rows={2}
            maxLength={2000}
            lang={lang}
            placeholder={tool === "homework" ? t("homeworkPlaceholder") : t("tutorPlaceholder")}
            className="w-full resize-none rounded-xl p-2 text-[16px] outline-none"
          />
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {canListen ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={listen}
                  aria-pressed={listening}
                >
                  <Mic aria-hidden />
                  {listening ? t("listening") : t("speak")}
                </Button>
              ) : null}
              {tool === "homework" ? (
                <label className="flex min-h-10 items-center gap-2 text-sm font-semibold">
                  <input
                    type="checkbox"
                    checked={answerWanted}
                    onChange={(e) => setAnswerWanted(e.target.checked)}
                    className="accent-primary size-5"
                  />
                  {t("showAnswer")}
                </label>
              ) : null}
            </div>
            <Button type="submit" disabled={!draft.trim() || busy}>
              <SendHorizontal aria-hidden />
              {t("send")}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

function Feedback({ profileId, messageId }: { profileId: string; messageId: string }) {
  const t = useTranslations("ai");
  const [sent, setSent] = useState<string | null>(null);
  const give = async (rating: 1 | -1 | null, reason?: "wrong" | "unsafe") => {
    if (await sendFeedback(profileId, messageId, rating, reason))
      setSent(reason ? t("reported") : t("thanks"));
  };
  if (sent) return <span className="text-muted text-sm">{sent}</span>;
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => void give(1)} aria-label={t("helpful")}>
        <ThumbsUp aria-hidden />
      </Button>
      <Button variant="ghost" size="sm" onClick={() => void give(-1)} aria-label={t("notHelpful")}>
        <ThumbsDown aria-hidden />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => void give(null, "wrong")}
        aria-label={t("report")}
      >
        <Flag aria-hidden />
      </Button>
    </>
  );
}
