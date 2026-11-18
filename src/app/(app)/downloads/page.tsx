"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Download, HardDrive, RefreshCw, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { ErrorState, LoadingState } from "@/components/content/load-state";
import { useActiveProfile } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { tr } from "@/lib/content/catalog";
import { useCatalog } from "@/lib/content/client";
import type { CatalogSubject } from "@/lib/content/types";
import { LOCALES, LOCALE_NAMES, type Locale } from "@/lib/i18n/config";
import { lessonGrade } from "@/lib/learning/path";
import {
  downloadableChapters,
  downloadSubject,
  formatBytes,
  offlineSupported,
  removeDownload,
  storageUse,
  subjectBytes,
  useDownloads,
} from "@/lib/offline/downloads";
import { useOnline } from "@/lib/use-online";
import { cn } from "@/lib/utils";

const GRADES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/** Downloads (FR-OFF-2): save whole subjects for use without internet. */
export default function DownloadsPage() {
  const t = useTranslations("downloads");
  const profile = useActiveProfile();
  const catalog = useCatalog();
  const downloads = useDownloads();
  const online = useOnline();
  const [grade, setGrade] = useState<number | null>(null);
  const [lang, setLang] = useState<Locale | null>(null);
  const [busy, setBusy] = useState<{ key: string; done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [usage, setUsage] = useState<{ usage: number; quota: number } | null>(null);
  const saveData = !!(
    globalThis.navigator as (Navigator & { connection?: { saveData?: boolean } }) | undefined
  )?.connection?.saveData;

  useEffect(() => {
    let alive = true;
    void storageUse().then((u) => alive && setUsage(u));
    return () => {
      alive = false;
    };
  }, [downloads]);

  if (!profile || catalog.status === "loading" || !downloads) return <LoadingState />;
  if (catalog.status !== "ready") return <ErrorState />;
  const cat = catalog.data;
  const g = grade ?? lessonGrade(profile.gradeLevel);
  const l = lang ?? profile.lang;
  const subjects = cat.subjects.filter(
    (s) => s.grade === g && downloadableChapters(s, l).length > 0,
  );

  const save = async (s: CatalogSubject) => {
    setError(null);
    setBusy({ key: s.key, done: 0, total: downloadableChapters(s, l).length });
    try {
      await downloadSubject(s, l, cat.version, (done, total) =>
        setBusy({ key: s.key, done, total }),
      );
    } catch {
      setError(t("failed"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-[860px] flex-col gap-5 px-3.5 py-5 lg:px-8 lg:py-10">
      <header>
        <h1 className="font-display flex items-center gap-2 text-[28px] leading-tight font-bold lg:text-[36px]">
          <Download aria-hidden className="text-primary size-8" />
          {t("title")}
        </h1>
        <p className="text-muted">{t("lead")}</p>
      </header>

      {!offlineSupported() ? (
        <p className="bg-accent-soft rounded-xl p-3">{t("unsupported")}</p>
      ) : null}
      {saveData ? <p className="bg-wash rounded-xl p-3 text-sm">{t("dataSaver")}</p> : null}
      {!online ? <p className="bg-wash rounded-xl p-3 text-sm">{t("offlineNote")}</p> : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="flex flex-col gap-1 font-semibold">
          {t("class")}
          <select
            value={g}
            onChange={(e) => setGrade(Number(e.target.value))}
            className="border-line bg-card min-h-12 rounded-xl border-[1.5px] px-3"
          >
            {GRADES.map((n) => (
              <option key={n} value={n}>
                {t("classN", { n })}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="flex flex-col gap-1">
          <legend className="font-semibold">{t("language")}</legend>
          <div className="flex gap-2">
            {LOCALES.map((x) => (
              <button
                key={x}
                type="button"
                aria-pressed={x === l}
                onClick={() => setLang(x)}
                className={cn(
                  "min-h-12 rounded-xl border-[1.5px] px-3 font-semibold",
                  x === l ? "border-primary bg-primary-soft" : "border-line bg-card",
                )}
              >
                {/* Other scripts use the phone's font, as in the language picker. */}
                <span lang={x} className={cn(x !== profile.lang && "font-[system-ui,sans-serif]")}>
                  {LOCALE_NAMES[x]}
                </span>
              </button>
            ))}
          </div>
        </fieldset>
      </div>

      {error ? (
        <p role="alert" className="text-danger font-semibold">
          {error}
        </p>
      ) : null}
      {!subjects.length ? <p className="text-muted text-lg">{t("nothing")}</p> : null}

      <ul className="flex flex-col gap-3">
        {subjects.map((s) => {
          const rec = downloads.get(`${s.key}:${l}`);
          const saved = !!rec && rec.version === cat.version;
          const outdated = !!rec && rec.version !== cat.version;
          const running = busy?.key === s.key;
          const chapters = downloadableChapters(s, l).length;
          return (
            <li
              key={s.key}
              className="bg-card border-line flex flex-col gap-3 rounded-2xl border-[1.5px] p-4 sm:flex-row sm:items-center"
            >
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-[17px] font-bold">{tr(s.name, l)}</span>
                <span className="text-muted text-sm">
                  {t("chapters", { count: chapters })} · {formatBytes(subjectBytes(s, l), l)}
                </span>
                {saved ? (
                  <span className="text-success inline-flex items-center gap-1 text-sm font-semibold">
                    <CheckCircle2 aria-hidden className="size-4" />
                    {t("saved")}
                  </span>
                ) : outdated ? (
                  <span className="text-accent-ink text-sm font-semibold">{t("outdated")}</span>
                ) : null}
                {running ? (
                  <div
                    role="progressbar"
                    aria-label={t("saving", { name: tr(s.name, l) })}
                    aria-valuemin={0}
                    aria-valuemax={busy.total}
                    aria-valuenow={busy.done}
                    className="bg-wash mt-2 h-2 overflow-hidden rounded-full"
                  >
                    <div
                      className="bg-primary h-full"
                      style={{ width: `${busy.total ? (busy.done / busy.total) * 100 : 0}%` }}
                    />
                  </div>
                ) : null}
              </div>
              <div className="flex gap-2">
                {!saved ? (
                  <Button onClick={() => void save(s)} disabled={!online || !!busy}>
                    {outdated ? <RefreshCw aria-hidden /> : <Download aria-hidden />}
                    {running ? t("savingShort") : outdated ? t("update") : t("save")}
                  </Button>
                ) : null}
                {rec ? (
                  <Button
                    variant="ghost"
                    onClick={() => void removeDownload(s, l)}
                    disabled={!!busy}
                  >
                    <Trash2 aria-hidden />
                    {t("remove")}
                  </Button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      {usage ? (
        <p className="text-muted flex items-center gap-2 text-sm">
          <HardDrive aria-hidden className="size-4" />
          {t("storage", {
            used: formatBytes(usage.usage, profile.lang),
            free: formatBytes(Math.max(0, usage.quota - usage.usage), profile.lang),
          })}
        </p>
      ) : null}
    </div>
  );
}
