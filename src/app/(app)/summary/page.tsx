"use client";

import { useState } from "react";
import { ScrollText, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { ModeBanner } from "@/components/ai/mode-banner";
import { NotesView } from "@/components/ai/notes-view";
import { LoadingState } from "@/components/content/load-state";
import { useActiveProfile } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { aiMode, callAi } from "@/lib/ai/client";
import { notesFromLessons } from "@/lib/ai/notes";
import { useLocalIndex } from "@/lib/ai/use-local-index";
import { tr } from "@/lib/content/catalog";
import type { SummaryBody } from "@/lib/content/schemas";
import type { LocalProfile } from "@/lib/db";
import { useOnline } from "@/lib/use-online";
import { useApp } from "@/stores/app";

/** Chapter Notes (FR-AI-5): AI notes online; notes built from reviewed lessons otherwise. */
export default function SummaryPage() {
  const profile = useActiveProfile();
  if (!profile) return null;
  return <Notes key={profile.id} profile={profile} />;
}

function Notes({ profile }: { profile: LocalProfile }) {
  const t = useTranslations("ai");
  const online = useOnline();
  const signedIn = !!useApp((s) => s.session);
  const mode = aiMode(profile, online, signedIn);
  const local = useLocalIndex(profile);
  const [chapterKey, setChapterKey] = useState("");
  const [notes, setNotes] = useState<{ body: SummaryBody; ai: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [limitHit, setLimitHit] = useState(false);

  if (local.loading) return <LoadingState />;
  const lang = local.lang ?? profile.lang;
  const chapters = [...new Map(local.path.map((e) => [e.chapterKey, e])).values()];
  const chosen = chapters.find((e) => e.chapterKey === chapterKey) ?? chapters[0];
  const chapterTitle = chosen
    ? tr(chosen.subjectInfo.chapters.find((c) => c.key === chosen.chapterKey)!.title, lang)
    : "";

  const offlineNotes = () => {
    const pack = local.packs?.find((p) => p.chapter === chosen.chapterKey);
    return notesFromLessons(pack?.concepts ?? []);
  };

  const make = async () => {
    // A chapter with a written summary (schema v2) uses it: reviewed text, offline, no AI quota.
    const stored = local.packs?.find((p) => p.chapter === chosen.chapterKey)?.summary;
    if (stored) {
      setNotes({ body: stored, ai: false });
      return;
    }
    if (mode !== "online" || limitHit) {
      setNotes({ body: offlineNotes(), ai: false });
      return;
    }
    setBusy(true);
    const res = await callAi({
      tool: "summary",
      profileId: profile.id,
      lang,
      messages: [{ role: "user", content: `Make chapter notes for "${chapterTitle}".` }],
    });
    setBusy(false);
    if (res.kind === "answer") setNotes({ body: res.data as SummaryBody, ai: true });
    else {
      if (res.kind === "error" && res.status === 429) setLimitHit(true);
      setNotes({ body: offlineNotes(), ai: false });
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-5 px-3.5 py-5 lg:px-8 lg:py-10">
      <header>
        <h1 className="font-display flex items-center gap-2 text-[28px] leading-tight font-bold lg:text-[36px]">
          <ScrollText aria-hidden className="text-primary size-8" />
          {t("notesTitle")}
        </h1>
        <p className="text-muted">{t("notesLead")}</p>
      </header>
      <ModeBanner mode={mode} limitHit={limitHit} />
      {!chosen ? (
        <p className="text-lg">{t("noLessons")}</p>
      ) : (
        <div className="bg-card border-line flex flex-col gap-3 rounded-2xl border-[1.5px] p-4 sm:flex-row sm:items-end">
          <label className="flex flex-1 flex-col gap-1 font-semibold">
            {t("chapter")}
            <select
              value={chosen.chapterKey}
              onChange={(e) => {
                setChapterKey(e.target.value);
                setNotes(null);
              }}
              className="border-line bg-card min-h-12 rounded-xl border-[1.5px] px-3"
            >
              {chapters.map((e) => (
                <option key={e.chapterKey} value={e.chapterKey}>
                  {tr(e.subjectInfo.name, lang)}:{" "}
                  {tr(e.subjectInfo.chapters.find((c) => c.key === e.chapterKey)!.title, lang)}
                </option>
              ))}
            </select>
          </label>
          <Button size="lg" onClick={() => void make()} disabled={busy}>
            {busy ? t("thinking") : t("makeNotes")}
          </Button>
        </div>
      )}
      {notes ? (
        <>
          <p className="text-muted flex items-center gap-1.5 text-sm">
            {notes.ai ? <Sparkles aria-hidden className="size-4" /> : null}
            {notes.ai ? t("aiMade") : t("notesFromLessons")}
          </p>
          <NotesView notes={notes.body} lang={lang} />
        </>
      ) : null}
    </div>
  );
}
