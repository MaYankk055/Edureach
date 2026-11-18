"use client";

import { useState, type FormEvent } from "react";
import { Gauge, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { ErrorState, LoadingState } from "@/components/content/load-state";
import { Panel, RoleShell } from "@/components/roles/role-shell";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import {
  adminOverview,
  coverage,
  listFlags,
  recentFeedback,
  searchUsers,
  setFlag,
  setUserRole,
  type AdminOverview,
  type CoverageRowLite,
} from "@/lib/roles/queries";
import { useRemote } from "@/lib/roles/use-remote";
import { getSupabase } from "@/lib/supabase/client";
import { useApp } from "@/stores/app";

const ROLES = ["student", "parent", "teacher", "reviewer", "admin"] as const;

/** Admin tools (FR-ROLE): usage at a glance, AI use, coverage, users and roles, flags, feedback. */
export default function AdminPage() {
  const t = useTranslations("admin");
  return (
    <RoleShell
      title={t("title")}
      lead={t("lead")}
      icon={<Gauge aria-hidden />}
      roles={["admin"]}
      wide
    >
      <div className="flex flex-col gap-4">
        <Overview />
        <Coverage />
        <Users />
        <div className="grid gap-4 lg:grid-cols-2">
          <Flags />
          <Feedback />
        </div>
      </div>
    </RoleShell>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="bg-wash rounded-xl p-3">
      <dt className="text-muted text-sm">{label}</dt>
      <dd className="text-2xl font-bold tabular-nums">{value}</dd>
    </div>
  );
}

function Overview() {
  const t = useTranslations("admin");
  const o = useRemote<AdminOverview>("admin:overview", adminOverview);
  if (o.status === "loading") return <LoadingState />;
  if (o.status === "error") return <ErrorState message={t("loadError")} />;
  const d = o.data;
  return (
    <>
      <Panel title={t("overview")}>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label={t("profiles")} value={d.profiles} />
          <Stat label={t("consented")} value={d.profiles_consented} />
          <Stat label={t("activeLearners")} value={d.active_learners_7d} />
          <Stat label={t("answers7d")} value={d.attempts_7d} />
          <Stat label={t("classes")} value={d.classes} />
          <Stat label={t("reviewOpen")} value={d.review_open} />
          <Stat label={t("feedback7d")} value={d.feedback_7d} />
          <Stat label={t("reports7d")} value={d.reports_7d} />
        </dl>
        <p className="text-muted text-sm">
          {t("accounts")}:{" "}
          {ROLES.map((r) => `${t(`role.${r}`)} ${d.users_by_role[r] ?? 0}`).join(" · ")}
        </p>
      </Panel>
      <Panel title={t("ai")}>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label={t("aiToday")} value={d.ai_requests_today} />
          <Stat label={t("ai7d")} value={d.ai_requests_7d} />
        </dl>
        {d.ai_by_model_7d.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-sm">
              <caption className="sr-only">{t("aiByModel")}</caption>
              <thead className="text-muted">
                <tr className="border-line border-b">
                  <th scope="col" className="py-2 pr-3">
                    {t("model")}
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right">
                    {t("answers")}
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right">
                    {t("tokensIn")}
                  </th>
                  <th scope="col" className="py-2 text-right">
                    {t("tokensOut")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {d.ai_by_model_7d.map((m) => (
                  <tr key={m.model} className="border-line border-b last:border-0">
                    <th scope="row" className="py-2 pr-3 font-mono font-normal">
                      {m.model}
                    </th>
                    <td className="py-2 pr-3 text-right tabular-nums">{m.answers}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{m.tokens_in}</td>
                    <td className="py-2 text-right tabular-nums">{m.tokens_out}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        <p className="text-muted text-sm">{t("costNote")}</p>
      </Panel>
    </>
  );
}

function Coverage() {
  const t = useTranslations("admin");
  const rows = useRemote<CoverageRowLite[]>("admin:coverage", coverage);
  return (
    <Panel title={t("coverage")}>
      {rows.status === "loading" ? <LoadingState /> : null}
      {rows.status === "error" ? <p className="text-danger">{t("loadError")}</p> : null}
      {rows.status === "ready" ? (
        rows.data.length === 0 ? (
          <p className="text-muted">{t("coverageEmpty")}</p>
        ) : (
          <div className="max-h-96 overflow-auto">
            <table className="w-full min-w-[480px] text-left text-sm">
              <caption className="sr-only">{t("coverage")}</caption>
              <thead className="text-muted bg-card sticky top-0">
                <tr className="border-line border-b">
                  <th scope="col" className="py-2 pr-3">
                    {t("grade")}
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    {t("subject")}
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    {t("lang")}
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right">
                    {t("concepts")}
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right">
                    {t("published")}
                  </th>
                  <th scope="col" className="py-2 text-right">
                    {t("complete")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.data.map((r) => (
                  <tr
                    key={`${r.grade_level}-${r.subject_code}-${r.lang}`}
                    className="border-line border-b last:border-0"
                  >
                    <td className="py-1.5 pr-3">{r.grade_level}</td>
                    <td className="py-1.5 pr-3">{r.subject_code}</td>
                    <td className="py-1.5 pr-3">{r.lang}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{r.concepts}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{r.lessons_published}</td>
                    <td className="py-1.5 text-right tabular-nums">
                      {r.concepts ? Math.round((r.lessons_published / r.concepts) * 100) : 0}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}
    </Panel>
  );
}

function Users() {
  const t = useTranslations("admin");
  const me = useApp((s) => s.session?.user.id ?? null);
  const [term, setTerm] = useState("");
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const users = useRemote(`admin:users:${query}`, (sb) => searchUsers(sb, query));

  const search = (e: FormEvent) => {
    e.preventDefault();
    setQuery(term);
  };
  const change = async (id: string, role: string) => {
    try {
      await setUserRole(getSupabase()!, id, role);
      setNotice(t("roleSaved"));
      users.reload();
    } catch {
      setNotice(t("roleError"));
    }
  };

  return (
    <Panel title={t("users")}>
      <form onSubmit={search} className="flex flex-wrap items-end gap-2">
        <Field
          label={t("search")}
          hint={t("searchHint")}
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          className="min-w-60 flex-1"
        />
        <Button type="submit" variant="outline">
          <Search aria-hidden />
          {t("searchButton")}
        </Button>
      </form>
      {notice ? (
        <p role="status" className="font-semibold">
          {notice}
        </p>
      ) : null}
      {users.status === "loading" ? <LoadingState /> : null}
      {users.status === "error" ? <p className="text-danger">{t("loadError")}</p> : null}
      {users.status === "ready" ? (
        <ul className="flex flex-col gap-1.5">
          {users.data.map((u) => (
            <li
              key={u.id}
              className="bg-wash flex flex-wrap items-center gap-2 rounded-xl px-3 py-2"
            >
              <span className="min-w-0 flex-1 truncate">
                <span className="font-semibold">{u.display_name || u.email || u.id}</span>
                {u.display_name && u.email ? (
                  <span className="text-muted text-sm"> · {u.email}</span>
                ) : null}
              </span>
              <label className="sr-only" htmlFor={`role-${u.id}`}>
                {t("roleFor", { name: u.email ?? u.id })}
              </label>
              <select
                id={`role-${u.id}`}
                value={u.role}
                disabled={u.id === me}
                onChange={(e) => change(u.id, e.target.value)}
                className="border-line bg-card min-h-11 rounded-xl border-[1.5px] px-2"
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {t(`role.${r}`)}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="text-muted text-sm">{t("rolesNote")}</p>
    </Panel>
  );
}

function Flags() {
  const t = useTranslations("admin");
  const flags = useRemote("admin:flags", listFlags);
  return (
    <Panel title={t("flags")}>
      {flags.status === "loading" ? <LoadingState /> : null}
      {flags.status === "error" ? <p className="text-danger">{t("loadError")}</p> : null}
      {flags.status === "ready" ? (
        <ul className="flex flex-col gap-1">
          {flags.data.map((f) => (
            <li key={f.key}>
              <label className="flex min-h-11 items-center gap-3">
                <input
                  type="checkbox"
                  className="size-5"
                  checked={f.enabled}
                  onChange={async () => {
                    try {
                      await setFlag(getSupabase()!, f.key, !f.enabled);
                    } finally {
                      flags.reload();
                    }
                  }}
                />
                <span className="font-mono text-sm">{f.key}</span>
              </label>
            </li>
          ))}
        </ul>
      ) : null}
    </Panel>
  );
}

function Feedback() {
  const t = useTranslations("admin");
  const rows = useRemote("admin:feedback", recentFeedback);
  return (
    <Panel title={t("feedback")}>
      {rows.status === "loading" ? <LoadingState /> : null}
      {rows.status === "error" ? <p className="text-danger">{t("loadError")}</p> : null}
      {rows.status === "ready" ? (
        rows.data.length === 0 ? (
          <p className="text-muted">{t("feedbackEmpty")}</p>
        ) : (
          <ul className="flex flex-col gap-1.5 text-sm">
            {rows.data.map((f) => (
              <li key={f.id} className="bg-wash rounded-xl px-3 py-2">
                <span className="font-semibold">
                  {f.report_reason
                    ? t("report", { reason: f.report_reason })
                    : f.rating === 1
                      ? "👍"
                      : f.rating === -1
                        ? "👎"
                        : ""}
                </span>{" "}
                <span className="text-muted">
                  {f.target_type} · {f.created_at.slice(0, 10)}
                </span>
                {f.comment ? <p className="mt-1">{f.comment}</p> : null}
              </li>
            ))}
          </ul>
        )
      ) : null}
    </Panel>
  );
}
