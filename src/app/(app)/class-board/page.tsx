"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { CloudOff, ListChecks, LogOut, Trophy, UsersRound } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { ErrorState, LoadingState } from "@/components/content/load-state";
import { useActiveProfile } from "@/components/providers";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { tr } from "@/lib/content/catalog";
import { useCatalog } from "@/lib/content/client";
import type { Catalog, CatalogConcept } from "@/lib/content/types";
import type { LocalProfile } from "@/lib/db";
import type { Locale } from "@/lib/i18n/config";
import { JOIN_CODE_RE, normaliseJoinCode } from "@/lib/profiles/service";
import {
  boardOptIn,
  classBoard,
  joinClass,
  leaveClass,
  listAssignments,
  myClasses,
  setBoardOptIn,
  type AssignmentRow,
  type MyClassRow,
} from "@/lib/roles/queries";
import { useRemote } from "@/lib/roles/use-remote";
import { getSupabase } from "@/lib/supabase/client";
import { useOnline } from "@/lib/use-online";
import { cn } from "@/lib/utils";
import { useApp } from "@/stores/app";

/**
 * My class: join with a code, see work set by the teacher, and the opt-in Class Board (XP this
 * week of classmates who chose to appear; FR-GAME: class only, no public ranking).
 */
export default function ClassBoardPage() {
  const t = useTranslations("board");
  const profile = useActiveProfile();
  const session = useApp((s) => s.session);
  const online = useOnline();
  if (!profile) return null;

  let body;
  if (!getSupabase() || !session || profile.accountId !== session.user.id || !profile.synced)
    body = <p className="bg-wash rounded-xl p-4">{t("needsAccount")}</p>;
  else if (profile.consent !== "granted")
    body = <p className="bg-wash rounded-xl p-4">{t("needsConsent")}</p>;
  else if (!online)
    body = (
      <p className="bg-wash flex items-center gap-2 rounded-xl p-4">
        <CloudOff aria-hidden className="size-5" />
        {t("offline")}
      </p>
    );
  else body = <MyClass profile={profile} />;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-3.5 py-5 lg:py-8">
      <h1 className="font-display flex items-center gap-2 text-3xl font-bold">
        <UsersRound aria-hidden className="text-primary size-8" />
        {t("title")}
      </h1>
      {body}
    </div>
  );
}

interface ClassInfo {
  classes: MyClassRow[];
  assignments: AssignmentRow[];
  optIn: boolean;
}

function MyClass({ profile }: { profile: LocalProfile }) {
  const t = useTranslations("board");
  const info = useRemote<ClassInfo>(`my-class:${profile.id}`, async (sb) => {
    const [classes, optIn] = await Promise.all([
      myClasses(sb, profile.id),
      boardOptIn(sb, profile.id),
    ]);
    const assignments = await listAssignments(
      sb,
      classes.map((c) => c.class_id),
    );
    return { classes, assignments, optIn };
  });
  const catalog = useCatalog();
  const cat = catalog.status === "ready" ? catalog.data : null;

  if (info.status === "loading") return <LoadingState />;
  if (info.status === "error") return <ErrorState message={t("loadError")} />;
  const { classes, assignments, optIn } = info.data;

  return (
    <div className="flex flex-col gap-4">
      {classes.map((c) => (
        <ClassCard
          key={c.class_id}
          cls={c}
          profile={profile}
          optIn={optIn}
          catalog={cat}
          assignments={assignments.filter((a) => a.class_id === c.class_id)}
          onChange={info.reload}
        />
      ))}
      <JoinForm profile={profile} first={classes.length === 0} onJoined={info.reload} />
    </div>
  );
}

function JoinForm({
  profile,
  first,
  onJoined,
}: {
  profile: LocalProfile;
  first: boolean;
  onJoined: () => void;
}) {
  const t = useTranslations("board");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const c = normaliseJoinCode(code);
    if (!JOIN_CODE_RE.test(c)) return setError(t("codeInvalid"));
    setBusy(true);
    setError(null);
    try {
      await joinClass(getSupabase()!, c, profile.id);
      setCode("");
      onJoined();
    } catch {
      setError(t("codeNotFound"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      onSubmit={submit}
      className="border-line bg-card flex flex-col gap-3 rounded-2xl border-[1.5px] p-4"
    >
      <h2 className="text-lg font-bold">{first ? t("joinTitle") : t("joinAnother")}</h2>
      {first ? <p className="text-muted">{t("joinLead")}</p> : null}
      <Field
        label={t("code")}
        hint={t("codeHint")}
        value={code}
        maxLength={8}
        autoCapitalize="characters"
        autoComplete="off"
        onChange={(e) => setCode(e.target.value)}
        error={error ?? undefined}
        className="max-w-xs"
      />
      <Button type="submit" disabled={busy} className="self-start">
        {t("join")}
      </Button>
    </form>
  );
}

function slugIndex(catalog: Catalog | null) {
  const map = new Map<string, CatalogConcept>();
  for (const s of catalog?.subjects ?? [])
    for (const ch of s.chapters) for (const c of ch.concepts) map.set(c.id, c);
  return map;
}

function ClassCard({
  cls,
  profile,
  optIn,
  catalog,
  assignments,
  onChange,
}: {
  cls: MyClassRow;
  profile: LocalProfile;
  optIn: boolean;
  catalog: Catalog | null;
  assignments: AssignmentRow[];
  onChange: () => void;
}) {
  const t = useTranslations("board");
  const lang = useLocale() as Locale;
  const concepts = useMemo(() => slugIndex(catalog), [catalog]);
  const board = useRemote(`board:${cls.class_id}:${optIn}`, (sb) =>
    classBoard(sb, cls.class_id, profile.id),
  );

  const toggle = async () => {
    try {
      await setBoardOptIn(getSupabase()!, profile.id, !optIn);
      onChange();
    } catch {
      window.alert(t("saveError"));
    }
  };
  const leave = async () => {
    if (!window.confirm(t("leaveConfirm", { name: cls.name }))) return;
    try {
      await leaveClass(getSupabase()!, cls.class_id, profile.id);
      onChange();
    } catch {
      window.alert(t("saveError"));
    }
  };

  return (
    <section
      aria-label={cls.name}
      className="border-line bg-card flex flex-col gap-4 rounded-2xl border-[1.5px] p-4 lg:p-5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold">{cls.name}</h2>
          {cls.teacher_name ? (
            <p className="text-muted text-sm">{t("teacher", { name: cls.teacher_name })}</p>
          ) : null}
        </div>
        <Button variant="ghost" size="sm" onClick={leave}>
          <LogOut aria-hidden />
          {t("leave")}
        </Button>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="flex items-center gap-2 font-bold">
          <ListChecks aria-hidden className="text-primary size-5" />
          {t("fromTeacher")}
        </h3>
        {assignments.length === 0 ? (
          <p className="text-muted">{t("noWork")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {assignments.map((a) => (
              <li key={a.id} className="bg-wash rounded-xl p-3">
                <p className="font-semibold">
                  {a.title}
                  {a.due_on ? (
                    <span className="text-muted text-sm font-normal">
                      {" "}
                      · {t("due", { date: a.due_on })}
                    </span>
                  ) : null}
                </p>
                <ul className="mt-1 flex flex-wrap gap-2">
                  {a.concept_ids.map((id) => {
                    const c = concepts.get(id);
                    if (!c) return null;
                    return (
                      <li key={id}>
                        <Link
                          href={`/practice?c=${c.slug}`}
                          className="border-line bg-card hover:border-primary/60 inline-flex min-h-11 items-center rounded-xl border-[1.5px] px-3 font-semibold"
                        >
                          {tr(c.title, lang)}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="flex items-center gap-2 font-bold">
          <Trophy aria-hidden className="text-accent-ink size-5" />
          {t("boardTitle")}
        </h3>
        <label className="flex min-h-12 items-center gap-3">
          <input type="checkbox" className="size-5" checked={optIn} onChange={toggle} />
          <span>{t("optIn")}</span>
        </label>
        <p className="text-muted text-sm">{t("optInHint")}</p>
        {board.status === "loading" ? <LoadingState /> : null}
        {board.status === "error" ? <p className="text-danger">{t("loadError")}</p> : null}
        {board.status === "ready" ? (
          board.data.length === 0 ? (
            <p className="text-muted">{t("boardEmpty")}</p>
          ) : (
            <ol className="flex flex-col gap-1.5" aria-label={t("boardTitle")}>
              {board.data.map((r, i) => (
                <li
                  key={`${r.nickname}-${i}`}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3 py-2",
                    r.is_mine ? "bg-primary-soft" : "bg-wash",
                  )}
                >
                  <Avatar avatar={r.avatar} size="sm" />
                  <span className="flex-1 font-semibold">
                    {r.nickname}
                    {r.is_mine ? (
                      <span className="text-muted font-normal"> · {t("you")}</span>
                    ) : null}
                  </span>
                  <span className="tabular-nums">{t("xp", { n: r.xp_7d })}</span>
                </li>
              ))}
            </ol>
          )
        ) : null}
      </div>
    </section>
  );
}
