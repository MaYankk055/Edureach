"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BookOpen, ChevronRight, Clock, Info } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActiveProfile } from "@/components/providers";
import { ErrorState, LoadingState } from "@/components/content/load-state";
import { subjectCounts, subjectsForGrade, tr } from "@/lib/content/catalog";
import { useCatalog } from "@/lib/content/client";
import { useDownloads } from "@/lib/offline/downloads";
import { cn } from "@/lib/utils";

const GRADES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export default function CoursesPage() {
  const t = useTranslations("courses");
  const profile = useActiveProfile();
  const catalog = useCatalog();
  const downloads = useDownloads();
  const [picked, setPicked] = useState<number | null>(null);
  const selectedChip = useRef<HTMLButtonElement>(null);
  const learnerGrade = profile?.gradeLevel && profile.gradeLevel > 0 ? profile.gradeLevel : 1;
  const grade = picked ?? learnerGrade;

  // On a phone the class chips scroll sideways; keep the chosen class in view.
  useEffect(() => {
    selectedChip.current?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [grade, profile?.id]);

  if (!profile) return null;
  const lang = profile.lang;

  return (
    <div className="mx-auto flex w-full max-w-[860px] flex-col gap-5 px-3.5 py-5 lg:px-8 lg:py-10">
      <header>
        <h1 className="font-display text-[28px] leading-tight font-bold lg:text-[36px]">
          {t("title")}
        </h1>
        <p className="text-muted text-[15px] lg:text-[17px]">{t("lead")}</p>
      </header>

      <nav aria-label={t("chooseClass")}>
        <ul className="-mx-3.5 flex gap-2 overflow-x-auto px-3.5 pb-1 lg:mx-0 lg:flex-wrap lg:px-0">
          {GRADES.map((g) => (
            <li key={g}>
              <button
                ref={g === grade ? selectedChip : undefined}
                type="button"
                aria-pressed={g === grade}
                onClick={() => setPicked(g)}
                className={cn(
                  "min-h-12 min-w-12 rounded-xl border-[1.5px] px-3 font-bold whitespace-nowrap",
                  g === grade
                    ? "border-primary bg-primary text-on-solid"
                    : "border-line bg-card hover:border-primary/50",
                )}
              >
                {t("classN", { n: g })}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {profile.board && profile.board !== "CBSE" ? (
        <p className="bg-wash text-muted flex gap-2 rounded-xl p-3 text-sm">
          <Info aria-hidden className="size-5 shrink-0" />
          {t("boardNote")}
        </p>
      ) : null}

      {catalog.status === "loading" ? <LoadingState /> : null}
      {catalog.status === "error" || catalog.status === "missing" ? <ErrorState /> : null}
      {catalog.status === "ready" ? (
        <ul className="grid gap-3 sm:grid-cols-2">
          {subjectsForGrade(catalog.data, grade).map((s) => {
            const counts = subjectCounts(s, lang);
            const empty = counts.concepts === 0;
            const inner = (
              <>
                <span
                  className={cn(
                    "grid size-12 shrink-0 place-items-center rounded-xl",
                    empty ? "bg-wash text-muted" : "bg-primary-soft text-primary",
                  )}
                >
                  <BookOpen aria-hidden className="size-6" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[17px] font-bold">{tr(s.name, lang)}</span>
                  {downloads?.has(`${s.key}:${lang}`) ? (
                    <span className="text-success text-xs font-bold">{t("savedOffline")}</span>
                  ) : null}
                  <span className="text-muted text-sm">
                    {empty
                      ? t("comingSoon")
                      : counts.published
                        ? t("lessonsReady", { count: counts.published })
                        : t("beingChecked", { count: counts.concepts })}
                  </span>
                </span>
                {empty ? (
                  <Clock aria-hidden className="text-muted size-5" />
                ) : (
                  <ChevronRight aria-hidden className="text-muted size-5" />
                )}
              </>
            );
            return (
              <li key={s.key}>
                {empty ? (
                  <div className="border-line bg-card flex min-h-20 items-center gap-3 rounded-2xl border-[1.5px] border-dashed p-3.5 opacity-80">
                    {inner}
                  </div>
                ) : (
                  <Link
                    href={`/courses/subject?key=${s.key}`}
                    className="border-line bg-card hover:border-primary/60 flex min-h-20 items-center gap-3 rounded-2xl border-[1.5px] p-3.5"
                  >
                    {inner}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
