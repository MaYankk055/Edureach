"use client";

import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { CircleCheck, HeartHandshake, LifeBuoy, Lightbulb } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { LoadingState } from "@/components/content/load-state";
import { Panel, RoleShell } from "@/components/roles/role-shell";
import { Avatar } from "@/components/ui/avatar";
import { tr } from "@/lib/content/catalog";
import { useCatalog } from "@/lib/content/client";
import { db, type LocalProfile } from "@/lib/db";
import type { Locale } from "@/lib/i18n/config";
import { loadLearner, summarise } from "@/lib/learning/learner";
import { learnerWeek } from "@/lib/roles/queries";
import { conceptIndex } from "@/lib/roles/report";
import { weekFromDevice, weekFromServer, weekHeadline, type WeekSummary } from "@/lib/roles/week";
import { getSupabase } from "@/lib/supabase/client";
import { useNow } from "@/lib/use-now";
import { useOnline } from "@/lib/use-online";
import { useApp } from "@/stores/app";

/**
 * Parent summary (FR-ROLE): each child's last 7 days in plain words. Built from this phone's own
 * log (works offline, includes answers not yet saved) and, when online, the account's server copy
 * (includes other phones). The last server copy is kept on the phone for offline viewing.
 */
export default function FamilyPage() {
  const t = useTranslations("family");
  return (
    <RoleShell
      title={t("title")}
      lead={t("lead")}
      icon={<HeartHandshake aria-hidden />}
      roles="signedIn"
    >
      <Children />
    </RoleShell>
  );
}

function Children() {
  const t = useTranslations("family");
  const uid = useApp((s) => s.session?.user.id ?? null);
  const profiles = useLiveQuery(
    () =>
      db()
        .profiles.filter((p) => p.accountId === uid || p.accountId === null)
        .sortBy("createdAt"),
    [uid],
  );
  if (!profiles) return <LoadingState />;
  if (profiles.length === 0) return <p className="bg-wash rounded-xl p-4">{t("noChildren")}</p>;
  return (
    <div className="flex flex-col gap-4">
      {profiles.map((p) => (
        <ChildWeek key={p.id} profile={p} />
      ))}
      <Panel title={t("tipsTitle")}>
        <ul className="flex flex-col gap-2">
          {(["tip1", "tip2", "tip3"] as const).map((k) => (
            <li key={k} className="flex gap-2">
              <Lightbulb aria-hidden className="text-accent-ink mt-0.5 size-5 shrink-0" />
              {t(k)}
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

const weekKey = (id: string) => `week:${id}`;
interface CachedWeek {
  at: number;
  week: WeekSummary;
}

function useServerWeek(profile: LocalProfile): CachedWeek | null | undefined {
  const online = useOnline();
  const cached = useLiveQuery(() => db().kv.get(weekKey(profile.id)), [profile.id]);
  const canAsk = online && profile.synced && profile.consent === "granted";
  useEffect(() => {
    const sb = getSupabase();
    if (!sb || !canAsk) return;
    learnerWeek(sb, profile.id).then(
      (row) =>
        row &&
        db().kv.put({
          key: weekKey(profile.id),
          value: { at: Date.now(), week: weekFromServer(row) } satisfies CachedWeek,
        }),
      () => undefined,
    );
  }, [canAsk, profile.id]);
  if (cached === undefined) return undefined;
  return (cached?.value as CachedWeek | undefined) ?? null;
}

function ChildWeek({ profile }: { profile: LocalProfile }) {
  const t = useTranslations("family");
  const lang = useLocale() as Locale;
  const now = useNow();
  const snap = useLiveQuery(() => loadLearner(profile.id), [profile.id]);
  const server = useServerWeek(profile);
  const catalog = useCatalog();
  const cat = catalog.status === "ready" ? catalog.data : null;
  const concepts = useMemo(() => conceptIndex(cat), [cat]);
  const [showAll, setShowAll] = useState(false);

  if (!snap || server === undefined) return <LoadingState />;
  const view = summarise(snap, now);
  const local = weekFromDevice(snap.attempts, snap.xpEvents, view.states, now);
  // The server copy includes other phones; this phone's copy includes unsaved answers.
  const week = server && server.week.answered > local.answered ? server.week : local;
  const head = weekHeadline(week);
  const accuracy = week.answered ? Math.round((week.correct / week.answered) * 100) : null;
  const name = (id: string) => {
    const c = concepts.get(id);
    return c ? tr(c.title, lang) : null;
  };
  const mastered = week.masteredIds.map(name).filter((n): n is string => !!n);
  const weak = week.weakIds.map(name).filter((n): n is string => !!n);

  return (
    <section
      aria-label={profile.nickname}
      className="border-line bg-card flex flex-col gap-4 rounded-2xl border-[1.5px] p-4 lg:p-5"
    >
      <div className="flex items-center gap-3">
        <Avatar avatar={profile.avatar} />
        <div className="min-w-0">
          <h2 className="text-xl font-bold">{profile.nickname}</h2>
          <p className="text-muted text-sm">
            {profile.gradeLevel != null ? t("grade", { n: profile.gradeLevel }) : null}
          </p>
        </div>
      </div>
      <p className="text-lg" data-testid="week-headline">
        {t(head.key, { name: profile.nickname, ...head.values })}
      </p>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label={t("daysActive")} value={`${week.activeDays} / 7`} />
        <Stat label={t("answered")} value={String(week.answered)} />
        <Stat label={t("accuracy")} value={accuracy === null ? "–" : `${accuracy}%`} />
        <Stat label={t("lessons")} value={String(week.lessons)} />
      </dl>
      {mastered.length ? (
        <div className="flex gap-2">
          <CircleCheck aria-hidden className="text-success mt-0.5 size-5 shrink-0" />
          <p>
            <span className="font-semibold">{t("learnedThisWeek")}</span>{" "}
            {(showAll ? mastered : mastered.slice(0, 5)).join(", ")}
            {mastered.length > 5 && !showAll ? (
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className="text-primary-strong ml-1 font-semibold underline"
              >
                {t("more", { n: mastered.length - 5 })}
              </button>
            ) : null}
          </p>
        </div>
      ) : null}
      {weak.length ? (
        <div className="flex gap-2">
          <LifeBuoy aria-hidden className="text-accent-ink mt-0.5 size-5 shrink-0" />
          <p>
            <span className="font-semibold">{t("needsHelp")}</span> {weak.slice(0, 5).join(", ")}
          </p>
        </div>
      ) : null}
      <p className="text-muted text-sm">
        {server && week === server.week
          ? t("fromAccount", { when: new Date(server.at).toLocaleString(lang) })
          : profile.synced
            ? t("fromPhone")
            : t("fromPhoneOnly")}
      </p>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-wash rounded-xl p-3">
      <dt className="text-muted text-sm">{label}</dt>
      <dd className="text-2xl font-bold tabular-nums">{value}</dd>
    </div>
  );
}
