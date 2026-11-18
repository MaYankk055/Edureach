"use client";

import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Camera, Clock, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { AiText } from "@/components/ai/chat";
import { ModeBanner } from "@/components/ai/mode-banner";
import { useActiveProfile } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { aiMode, callAi } from "@/lib/ai/client";
import { compressPhoto } from "@/lib/ai/notes";
import { db, type LocalProfile } from "@/lib/db";
import { uuidv7 } from "@/lib/ids";
import { useOnline } from "@/lib/use-online";
import { useApp } from "@/stores/app";

interface QueuedPhoto {
  id: string;
  dataUrl: string;
  note: string;
  at: number;
}

const queueKey = (profileId: string) => `photo-queue:${profileId}`;

/**
 * Photo Solve (FR-AI-4). Online with an account: the vision model explains the question.
 * Otherwise the photo waits on this phone ("will solve when online") and nothing is uploaded.
 */
export default function PhotoPage() {
  const profile = useActiveProfile();
  if (!profile) return null;
  return <Photo key={profile.id} profile={profile} />;
}

function Photo({ profile }: { profile: LocalProfile }) {
  const t = useTranslations("ai");
  const online = useOnline();
  const signedIn = !!useApp((s) => s.session);
  const mode = aiMode(profile, online, signedIn);
  const [photo, setPhoto] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const queue = useLiveQuery(
    async () =>
      ((await db().kv.get(queueKey(profile.id)))?.value as QueuedPhoto[] | undefined) ?? [],
    [profile.id],
    [] as QueuedPhoto[],
  );

  const saveQueue = (items: QueuedPhoto[]) =>
    db().kv.put({ key: queueKey(profile.id), value: items });

  const solve = async (dataUrl: string, text: string, queuedId?: string) => {
    if (mode !== "online") {
      if (!queuedId)
        await saveQueue([...queue, { id: uuidv7(), dataUrl, note: text, at: Date.now() }]);
      setAnswer(t("photoQueued"));
      setPhoto(null);
      setNote("");
      return;
    }
    setBusy(true);
    const res = await callAi({
      tool: "photo",
      profileId: profile.id,
      lang: profile.lang,
      messages: [
        { role: "user", content: text || "Please help me with the question in this photo." },
      ],
      image: { mediaType: "image/jpeg", base64: dataUrl.split(",")[1] },
    });
    setBusy(false);
    if (res.kind === "answer" || res.kind === "refusal") {
      setAnswer(res.text);
      if (queuedId) await saveQueue(queue.filter((q) => q.id !== queuedId));
    } else {
      setAnswer(res.status === 429 ? t("limitReached") : t("aiError"));
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-5 px-3.5 py-5 lg:px-8 lg:py-10">
      <header>
        <h1 className="font-display flex items-center gap-2 text-[28px] leading-tight font-bold lg:text-[36px]">
          <Camera aria-hidden className="text-primary size-8" />
          {t("photoTitle")}
        </h1>
        <p className="text-muted">{t("photoLead")}</p>
      </header>
      <ModeBanner mode={mode} />
      <div className="bg-card border-line flex flex-col gap-3 rounded-2xl border-[1.5px] p-4">
        <label className="border-primary bg-primary-soft text-primary-strong flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-2xl border-[1.5px] border-dashed font-bold">
          <Camera aria-hidden className="size-5" />
          {photo ? t("photoRetake") : t("photoTake")}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) {
                setAnswer(null);
                setPhoto(await compressPhoto(file));
              }
            }}
          />
        </label>
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- local data URL preview
          <img src={photo} alt={t("photoPreview")} className="max-h-72 rounded-xl object-contain" />
        ) : null}
        <label className="flex flex-col gap-1 font-semibold">
          {t("photoNote")}
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={300}
            className="border-line min-h-12 rounded-xl border-[1.5px] px-3"
          />
        </label>
        <Button
          size="lg"
          disabled={!photo || busy}
          onClick={() => photo && void solve(photo, note)}
        >
          {busy ? t("thinking") : mode === "online" ? t("photoSolve") : t("photoSave")}
        </Button>
      </div>
      {answer ? (
        <p
          aria-live="polite"
          lang={profile.lang}
          className="bg-card border-line rounded-2xl border-[1.5px] p-4 whitespace-pre-line"
        >
          <AiText text={answer} citations={[]} />
        </p>
      ) : null}
      {queue.length ? (
        <section className="flex flex-col gap-2">
          <h2 className="font-display flex items-center gap-2 text-xl font-bold">
            <Clock aria-hidden className="size-5" />
            {t("photoWaiting", { count: queue.length })}
          </h2>
          <ul className="flex flex-col gap-2">
            {queue.map((q) => (
              <li
                key={q.id}
                className="bg-card border-line flex items-center gap-3 rounded-2xl border-[1.5px] p-2.5"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- local data URL */}
                <img
                  src={q.dataUrl}
                  alt={t("photoPreview")}
                  className="size-16 rounded-lg object-cover"
                />
                <span className="text-muted flex-1 text-sm">{q.note || t("photoNoNote")}</span>
                {mode === "online" ? (
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() => void solve(q.dataUrl, q.note, q.id)}
                  >
                    {t("photoSolve")}
                  </Button>
                ) : null}
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={t("photoDelete")}
                  onClick={() => void saveQueue(queue.filter((x) => x.id !== q.id))}
                >
                  <Trash2 aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
