"use client";

import { Suspense, useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import {
  ClipboardCopy,
  FileDown,
  ListChecks,
  RefreshCw,
  Trash2,
  TriangleAlert,
  UsersRound,
} from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { ErrorState, LoadingState } from "@/components/content/load-state";
import { downloadText, Panel, RoleShell } from "@/components/roles/role-shell";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { tr } from "@/lib/content/catalog";
import { useCatalog } from "@/lib/content/client";
import type { Catalog } from "@/lib/content/types";
import type { Locale } from "@/lib/i18n/config";
import { fileSlug } from "@/lib/roles/csv";
import {
  assignmentProgress,
  classMastery,
  classProgress,
  createAssignment,
  deleteAssignment,
  getClass,
  listAssignments,
  newJoinCode,
  removeMember,
  type AssignmentRow,
  type ClassRow,
  type MasteryRow,
  type ProgressRow,
} from "@/lib/roles/queries";
import {
  band,
  classCsv,
  conceptIndex,
  heatmap,
  pct,
  weakConcepts,
  type Band,
  type ConceptInfo,
} from "@/lib/roles/report";
import { useRemote } from "@/lib/roles/use-remote";
import { getSupabase } from "@/lib/supabase/client";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";

export default function ClassPage() {
  const t = useTranslations("teach");
  return (
    <RoleShell
      title={t("classTitle")}
      icon={<UsersRound aria-hidden />}
      roles={["teacher", "admin"]}
      back={{ href: "/teach", label: t("allClasses") }}
      wide
    >
      <Suspense fallback={<LoadingState />}>
        <ClassView />
      </Suspense>
    </RoleShell>
  );
}

interface ClassData {
  cls: ClassRow;
  progress: ProgressRow[];
  mastery: MasteryRow[];
  assignments: AssignmentRow[];
}

async function loadClass(id: string): Promise<ClassData | null> {
  const sb = getSupabase()!;
  const cls = await getClass(sb, id);
  if (!cls) return null;
  const [progress, assignments] = await Promise.all([
    classProgress(sb, id),
    listAssignments(sb, [id]),
  ]);
  const mastery = await classMastery(
    sb,
    progress.map((p) => p.profile_id),
  );
  return { cls, progress, mastery, assignments };
}

function ClassView() {
  const t = useTranslations("teach");
  const id = useSearchParams().get("id");
  const data = useRemote(id ? `class:${id}` : null, () => loadClass(id!));
  const catalog = useCatalog();
  const cat = catalog.status === "ready" ? catalog.data : null;
  const concepts = useMemo(() => conceptIndex(cat), [cat]);

  if (!id) return <ErrorState message={t("notFound")} />;
  if (data.status === "loading") return <LoadingState />;
  if (data.status === "error") return <ErrorState message={t("loadError")} />;
  if (!data.data) return <ErrorState message={t("notFound")} />;
  const { cls, progress, mastery, assignments } = data.data;

  return (
    <div className="flex flex-col gap-4">
      <ClassHeader
        cls={cls}
        progress={progress}
        mastery={mastery}
        concepts={concepts}
        onChange={data.reload}
      />
      <Learners classId={cls.id} progress={progress} onChange={data.reload} />
      <HeatmapPanel progress={progress} mastery={mastery} concepts={concepts} />
      <WeakPanel mastery={mastery} concepts={concepts} learners={progress.length} />
      <Assignments
        cls={cls}
        catalog={cat}
        concepts={concepts}
        assignments={assignments}
        progress={progress}
        onChange={data.reload}
      />
    </div>
  );
}

function useTitle() {
  const lang = useLocale() as Locale;
  return (text: Parameters<typeof tr>[0]) => tr(text, lang);
}

function ClassHeader({
  cls,
  progress,
  mastery,
  concepts,
  onChange,
}: {
  cls: ClassRow;
  progress: ProgressRow[];
  mastery: MasteryRow[];
  concepts: Map<string, ConceptInfo>;
  onChange: () => void;
}) {
  const t = useTranslations("teach");
  const title = useTitle();
  const [notice, setNotice] = useState<string | null>(null);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(cls.join_code);
      setNotice(t("copied"));
    } catch {
      setNotice(null);
    }
  };
  const regenerate = async () => {
    if (!window.confirm(t("newCodeConfirm"))) return;
    try {
      await newJoinCode(getSupabase()!, cls.id);
      setNotice(t("newCodeDone"));
      onChange();
    } catch {
      setNotice(t("actionError"));
    }
  };
  const exportCsv = () => {
    const day = new Date().toISOString().slice(0, 10);
    downloadText(`${fileSlug(cls.name)}-${day}.csv`, classCsv(progress, mastery, concepts, title));
  };

  return (
    <section
      aria-label={cls.name}
      className="border-line bg-card flex flex-col gap-4 rounded-2xl border-[1.5px] p-4 lg:flex-row lg:items-center lg:p-5"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 className="font-display truncate text-2xl font-bold">{cls.name}</h2>
        <p className="text-muted">
          {cls.grade_level != null ? `${t("grade", { n: cls.grade_level })} · ` : ""}
          {t("learnerCount", { n: progress.length })}
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-2">
          <span className="text-muted">{t("joinCode")}</span>
          <span
            data-testid="join-code"
            className="bg-wash rounded-xl px-3 py-1.5 font-mono text-2xl font-bold tracking-[0.2em]"
          >
            {cls.join_code}
          </span>
        </p>
        <p className="text-muted text-sm">{t("joinHint")}</p>
        {notice ? (
          <p role="status" className="text-success text-sm font-semibold">
            {notice}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={copy}>
          <ClipboardCopy aria-hidden />
          {t("copyCode")}
        </Button>
        <Button variant="outline" size="sm" onClick={regenerate}>
          <RefreshCw aria-hidden />
          {t("newCode")}
        </Button>
        <Button size="sm" onClick={exportCsv} disabled={progress.length === 0}>
          <FileDown aria-hidden />
          {t("exportCsv")}
        </Button>
      </div>
    </section>
  );
}

function Learners({
  classId,
  progress,
  onChange,
}: {
  classId: string;
  progress: ProgressRow[];
  onChange: () => void;
}) {
  const t = useTranslations("teach");
  const format = useFormatter();
  const now = useNow();
  const remove = async (p: ProgressRow) => {
    if (!window.confirm(t("removeConfirm", { name: p.nickname }))) return;
    try {
      await removeMember(getSupabase()!, classId, p.profile_id);
      onChange();
    } catch {
      window.alert(t("actionError"));
    }
  };

  return (
    <Panel title={t("learners")}>
      {progress.length === 0 ? (
        <p className="bg-wash rounded-xl p-4">{t("noLearners")}</p>
      ) : (
        <div className="-mx-1 overflow-x-auto px-1">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <caption className="sr-only">{t("learnersCaption")}</caption>
            <thead className="text-muted text-sm">
              <tr className="border-line border-b">
                <th scope="col" className="py-2 pr-3 font-semibold">
                  {t("colLearner")}
                </th>
                <th scope="col" className="py-2 pr-3 font-semibold">
                  {t("colLastActive")}
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">
                  {t("colAnswers")}
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">
                  {t("colAccuracy")}
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">
                  {t("colMastered")}
                </th>
                <th scope="col" className="py-2 font-semibold">
                  <span className="sr-only">{t("colActions")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {progress.map((p) => {
                const acc = pct(p.correct_7d, p.answered_7d);
                return (
                  <tr key={p.profile_id} className="border-line border-b last:border-0">
                    <th scope="row" className="py-2 pr-3 font-semibold">
                      <span className="flex items-center gap-2">
                        <Avatar avatar={p.avatar} size="sm" />
                        {p.nickname}
                      </span>
                    </th>
                    <td className="text-muted py-2 pr-3">
                      {p.last_active
                        ? format.relativeTime(new Date(p.last_active), now)
                        : t("never")}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">{p.answered_7d}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {acc === null ? "–" : `${acc}%`}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">{p.concepts_mastered}</td>
                    <td className="py-2 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => remove(p)}
                        aria-label={t("removeLearner", { name: p.nickname })}
                      >
                        <Trash2 aria-hidden />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="text-muted mt-2 text-sm">{t("last7Days")}</p>
        </div>
      )}
    </Panel>
  );
}

const BAND_STYLE: Record<Band, string> = {
  none: "bg-card text-muted border-[1.5px] border-dashed border-line",
  low: "bg-danger-soft text-danger",
  mid: "bg-accent-soft text-accent-ink",
  high: "bg-primary-soft text-primary-strong",
  mastered: "bg-success text-on-solid",
};

function HeatmapPanel({
  progress,
  mastery,
  concepts,
}: {
  progress: ProgressRow[];
  mastery: MasteryRow[];
  concepts: Map<string, ConceptInfo>;
}) {
  const t = useTranslations("teach");
  const title = useTitle();
  const map = heatmap(mastery, concepts);
  const bandLabel = (b: Band) => t(`band.${b}`);

  return (
    <Panel title={t("heatmap")}>
      {map.concepts.length === 0 || progress.length === 0 ? (
        <p className="bg-wash rounded-xl p-4">{t("heatmapEmpty")}</p>
      ) : (
        <>
          <div className="-mx-1 overflow-x-auto px-1">
            <table className="border-separate border-spacing-1 text-sm" data-testid="heatmap">
              <caption className="sr-only">{t("heatmapCaption")}</caption>
              <thead>
                <tr>
                  <th scope="col" className="sr-only">
                    {t("colLearner")}
                  </th>
                  {map.concepts.map((c) => {
                    const info = concepts.get(c);
                    return (
                      <th
                        key={c}
                        scope="col"
                        className="h-36 w-11 min-w-11 align-bottom font-semibold"
                        title={info ? `${title(info.chapterTitle)} · ${title(info.title)}` : c}
                      >
                        <span className="inline-block max-h-36 rotate-180 overflow-hidden text-ellipsis whitespace-nowrap [writing-mode:vertical-rl]">
                          {info ? title(info.title) : t("unknownConcept")}
                        </span>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {progress.map((p) => (
                  <tr key={p.profile_id}>
                    <th scope="row" className="pr-2 text-left font-semibold whitespace-nowrap">
                      {p.nickname}
                    </th>
                    {map.concepts.map((c) => {
                      const cell = map.cell(p.profile_id, c);
                      const b = band(cell);
                      const value = cell && b !== "none" ? Math.round(cell.p_known * 100) : null;
                      return (
                        <td
                          key={c}
                          className={cn(
                            "h-11 w-11 rounded-lg text-center text-xs font-bold tabular-nums",
                            BAND_STYLE[b],
                          )}
                          title={bandLabel(b)}
                        >
                          {value === null ? (
                            <span className="sr-only">{bandLabel(b)}</span>
                          ) : (
                            <>
                              {value}
                              <span className="sr-only">%, {bandLabel(b)}</span>
                            </>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="flex flex-wrap gap-2 text-sm" aria-label={t("legend")}>
            {(["mastered", "high", "mid", "low", "none"] as Band[]).map((b) => (
              <li key={b} className="flex items-center gap-1.5">
                <span aria-hidden className={cn("size-4 rounded", BAND_STYLE[b])} />
                {bandLabel(b)}
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}

function WeakPanel({
  mastery,
  concepts,
  learners,
}: {
  mastery: MasteryRow[];
  concepts: Map<string, ConceptInfo>;
  learners: number;
}) {
  const t = useTranslations("teach");
  const title = useTitle();
  const weak = weakConcepts(mastery);
  return (
    <Panel title={t("weak")}>
      {weak.length === 0 ? (
        <p className="text-muted">{t("weakNone")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {weak.map((w) => {
            const info = concepts.get(w.conceptId);
            return (
              <li key={w.conceptId} className="bg-wash flex items-start gap-3 rounded-xl p-3">
                <TriangleAlert aria-hidden className="text-accent-ink mt-0.5 size-5 shrink-0" />
                <span>
                  <span className="font-bold">
                    {info ? title(info.title) : t("unknownConcept")}
                  </span>
                  {info ? <span className="text-muted"> · {title(info.chapterTitle)}</span> : null}
                  <span className="block text-sm">
                    {t("weakDetail", {
                      struggling: w.struggling,
                      practised: w.practised,
                      learners,
                      avg: Math.round(w.avgPKnown * 100),
                    })}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

function Assignments({
  cls,
  catalog,
  concepts,
  assignments,
  progress,
  onChange,
}: {
  cls: ClassRow;
  catalog: Catalog | null;
  concepts: Map<string, ConceptInfo>;
  assignments: AssignmentRow[];
  progress: ProgressRow[];
  onChange: () => void;
}) {
  const t = useTranslations("teach");
  const title = useTitle();
  const [open, setOpen] = useState<string | null>(null);

  const remove = async (a: AssignmentRow) => {
    if (!window.confirm(t("deleteAssignmentConfirm", { title: a.title }))) return;
    try {
      await deleteAssignment(getSupabase()!, a.id);
      onChange();
    } catch {
      window.alert(t("actionError"));
    }
  };

  return (
    <Panel title={t("assignments")}>
      <NewAssignment cls={cls} catalog={catalog} onCreated={onChange} />
      {assignments.length === 0 ? (
        <p className="text-muted">{t("noAssignments")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {assignments.map((a) => (
            <li key={a.id} className="border-line rounded-xl border-[1.5px] p-3">
              <div className="flex flex-wrap items-center gap-2">
                <ListChecks aria-hidden className="text-primary size-5" />
                <span className="flex-1 font-bold">{a.title}</span>
                {a.due_on ? (
                  <span className="text-muted text-sm">{t("dueOn", { date: a.due_on })}</span>
                ) : null}
                <Button
                  variant="outline"
                  size="sm"
                  aria-expanded={open === a.id}
                  onClick={() => setOpen(open === a.id ? null : a.id)}
                >
                  {t("seeProgress")}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => remove(a)}
                  aria-label={t("deleteAssignment", { title: a.title })}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
              <p className="text-muted mt-1 text-sm">
                {a.concept_ids
                  .map((c) => {
                    const info = concepts.get(c);
                    return info ? title(info.title) : t("unknownConcept");
                  })
                  .join(" · ")}
              </p>
              {open === a.id ? <AssignmentProgress id={a.id} progress={progress} /> : null}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function AssignmentProgress({ id, progress }: { id: string; progress: ProgressRow[] }) {
  const t = useTranslations("teach");
  const rows = useRemote(`assignment:${id}`, (sb) => assignmentProgress(sb, id));
  if (rows.status === "loading") return <LoadingState />;
  if (rows.status === "error") return <p className="text-danger">{t("loadError")}</p>;
  const by = new Map(rows.data.map((r) => [r.profile_id, r]));
  const started = rows.data.filter((r) => r.answered > 0).length;
  return (
    <div className="mt-3 flex flex-col gap-2">
      <p className="font-semibold">{t("startedCount", { started, total: progress.length })}</p>
      <ul className="grid gap-1.5 sm:grid-cols-2">
        {progress.map((p) => {
          const r = by.get(p.profile_id);
          return (
            <li key={p.profile_id} className="bg-wash flex items-center gap-2 rounded-lg px-3 py-2">
              <span className="flex-1">{p.nickname}</span>
              <span className="text-sm tabular-nums">
                {r && r.answered > 0
                  ? t("answeredCorrect", { answered: r.answered, correct: r.correct })
                  : t("notStarted")}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function NewAssignment({
  cls,
  catalog,
  onCreated,
}: {
  cls: ClassRow;
  catalog: Catalog | null;
  onCreated: () => void;
}) {
  const t = useTranslations("teach");
  const title = useTitle();
  const subjects = useMemo(
    () =>
      (catalog?.subjects ?? [])
        .filter((s) => cls.grade_level == null || s.grade === cls.grade_level)
        .filter((s) => s.chapters.length > 0)
        .sort((a, b) => a.grade - b.grade || a.sort - b.sort),
    [catalog, cls.grade_level],
  );
  const [chapterKey, setChapterKey] = useState("");
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [name, setName] = useState("");
  const [due, setDue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const chapter = subjects.flatMap((s) => s.chapters).find((c) => c.key === chapterKey) ?? null;
  const chosen = picked ?? new Set(chapter?.concepts.map((c) => c.id) ?? []);

  if (!catalog) return null;
  if (subjects.length === 0) return <p className="text-muted">{t("noContentForGrade")}</p>;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!chapter || chosen.size === 0) return setError(t("pickConcepts"));
    setBusy(true);
    setError(null);
    try {
      await createAssignment(getSupabase()!, {
        class_id: cls.id,
        title: name.trim() || title(chapter.title),
        chapter_key: chapter.key,
        concept_ids: chapter.concepts.map((c) => c.id).filter((id) => chosen.has(id)),
        due_on: due || null,
      });
      setChapterKey("");
      setPicked(null);
      setName("");
      setDue("");
      onCreated();
    } catch {
      setError(t("actionError"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="bg-wash flex flex-col gap-3 rounded-xl p-3">
      <p className="font-semibold">{t("newAssignment")}</p>
      <label className="flex flex-col gap-1.5 font-semibold">
        {t("chapter")}
        <select
          value={chapterKey}
          onChange={(e) => {
            setChapterKey(e.target.value);
            setPicked(null);
          }}
          className="border-line bg-card min-h-13 rounded-xl border-[1.5px] px-3"
        >
          <option value="">{t("chooseChapter")}</option>
          {subjects.map((s) => (
            <optgroup key={s.key} label={`${t("grade", { n: s.grade })} · ${title(s.name)}`}>
              {s.chapters.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.number}. {title(c.title)}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      {chapter ? (
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 font-semibold">{t("concepts")}</legend>
          {chapter.concepts.map((c) => (
            <label key={c.id} className="flex min-h-11 items-center gap-2.5">
              <input
                type="checkbox"
                className="size-5"
                checked={chosen.has(c.id)}
                onChange={(e) => {
                  const next = new Set(chosen);
                  if (e.target.checked) next.add(c.id);
                  else next.delete(c.id);
                  setPicked(next);
                }}
              />
              {title(c.title)}
            </label>
          ))}
        </fieldset>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label={t("assignmentTitle")}
          hint={t("assignmentTitleHint")}
          value={name}
          maxLength={120}
          onChange={(e) => setName(e.target.value)}
        />
        <Field
          label={t("due")}
          hint={t("dueHint")}
          type="date"
          value={due}
          onChange={(e) => setDue(e.target.value)}
        />
      </div>
      {error ? (
        <p role="alert" className="text-danger font-semibold">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={busy || !chapter} className="self-start">
        {t("setAssignment")}
      </Button>
    </form>
  );
}
