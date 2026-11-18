"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ChevronRight, Plus, School, UsersRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { ErrorState, LoadingState } from "@/components/content/load-state";
import { Panel, RoleShell } from "@/components/roles/role-shell";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { createClass, listMyTeachingClasses } from "@/lib/roles/queries";
import { useRemote } from "@/lib/roles/use-remote";
import { getSupabase } from "@/lib/supabase/client";
import { useApp } from "@/stores/app";

/** Teacher home: classes with their join codes, and a form to start a new class. */
export default function TeachPage() {
  const t = useTranslations("teach");
  return (
    <RoleShell
      title={t("title")}
      lead={t("lead")}
      icon={<School aria-hidden />}
      roles={["teacher", "admin"]}
    >
      <Classes />
    </RoleShell>
  );
}

function Classes() {
  const t = useTranslations("teach");
  const uid = useApp((s) => s.session?.user.id ?? null);
  const classes = useRemote(uid ? `classes:${uid}` : null, (sb) => listMyTeachingClasses(sb, uid!));

  return (
    <div className="flex flex-col gap-4">
      {classes.status === "loading" ? <LoadingState /> : null}
      {classes.status === "error" ? <ErrorState message={t("loadError")} /> : null}
      {classes.status === "ready" ? (
        classes.data.length === 0 ? (
          <p className="bg-wash rounded-xl p-4">{t("noClasses")}</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {classes.data.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/teach/class?id=${c.id}`}
                  className="border-line bg-card hover:border-primary/60 flex min-h-20 items-center gap-3 rounded-2xl border-[1.5px] p-4"
                >
                  <span className="bg-primary-soft text-primary-strong grid size-12 shrink-0 place-items-center rounded-xl">
                    <UsersRound aria-hidden className="size-6" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-lg font-bold">{c.name}</span>
                    <span className="text-muted text-sm">
                      {c.grade_level != null ? `${t("grade", { n: c.grade_level })} · ` : ""}
                      {t("code")}{" "}
                      <span className="text-ink font-mono font-bold tracking-wider">
                        {c.join_code}
                      </span>
                    </span>
                  </span>
                  <ChevronRight aria-hidden className="text-muted size-5" />
                </Link>
              </li>
            ))}
          </ul>
        )
      ) : null}
      <NewClass onCreated={classes.reload} />
    </div>
  );
}

function NewClass({ onCreated }: { onCreated: () => void }) {
  const t = useTranslations("teach");
  const [name, setName] = useState("");
  const [grade, setGrade] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ name: string; code: string } | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb || !name.trim()) return setError(t("nameNeeded"));
    setBusy(true);
    setError(null);
    try {
      const c = await createClass(sb, name.trim(), grade ? Number(grade) : null);
      setCreated({ name: c.name, code: c.join_code });
      setName("");
      setGrade("");
      onCreated();
    } catch {
      setError(t("createError"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title={t("newClass")}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <Field
          label={t("className")}
          hint={t("classNameHint")}
          value={name}
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
          error={error ?? undefined}
        />
        <label className="flex flex-col gap-1.5 font-semibold">
          {t("classGrade")}
          <select
            value={grade}
            onChange={(e) => setGrade(e.target.value)}
            className="border-line bg-card min-h-13 rounded-xl border-[1.5px] px-3"
          >
            <option value="">{t("mixedGrades")}</option>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
              <option key={g} value={g}>
                {t("grade", { n: g })}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" disabled={busy} className="self-start">
          <Plus aria-hidden />
          {t("create")}
        </Button>
      </form>
      {created ? (
        <p role="status" className="bg-success-soft text-success rounded-xl p-3 font-semibold">
          {t("created", { name: created.name, code: created.code })}
        </p>
      ) : null}
    </Panel>
  );
}
