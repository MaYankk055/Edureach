"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, LogIn } from "lucide-react";
import { useTranslations } from "next-intl";
import { LoadingState } from "@/components/content/load-state";
import { buttonVariants } from "@/components/ui/button";
import { Wordmark } from "@/components/ui/logo";
import { getSupabase } from "@/lib/supabase/client";
import { useAccountRole } from "@/lib/use-role";
import { useApp } from "@/stores/app";
import { ThemeToggle } from "@/components/theme-toggle";

/**
 * Page frame for the adult screens (teacher, parent, admin). They live outside the learner shell:
 * an adult doesn't need a learner profile or its PIN. `roles` limits who may see the content;
 * the database enforces the same rules, so this only decides what to show.
 */
export function RoleShell({
  title,
  lead,
  icon,
  roles,
  back,
  wide = false,
  children,
}: {
  title: string;
  lead?: string;
  icon: ReactNode;
  roles: readonly string[] | "signedIn";
  back?: { href: string; label: string };
  wide?: boolean;
  children: ReactNode;
}) {
  const t = useTranslations("roles");
  const session = useApp((s) => s.session);
  const authReady = useApp((s) => s.authReady);
  const role = useAccountRole();

  let body: ReactNode;
  if (!getSupabase()) body = <Notice>{t("notConfigured")}</Notice>;
  else if (!authReady || (session && role === undefined)) body = <LoadingState />;
  else if (!session)
    body = (
      <Notice>
        <span>{t("signInNeeded")}</span>
        <Link href="/login" className={buttonVariants({ variant: "outline", size: "sm" })}>
          <LogIn aria-hidden />
          {t("signIn")}
        </Link>
      </Notice>
    );
  else if (roles !== "signedIn" && !(role && roles.includes(role)))
    body = <Notice>{t("notAllowed")}</Notice>;
  else body = children;

  return (
    <main id="main" className="bg-bg flex flex-1 flex-col">
      <div
        className={`mx-auto flex w-full flex-col gap-5 px-3.5 py-6 lg:px-8 ${wide ? "max-w-[1180px]" : "max-w-[860px]"}`}
      >
        <div className="flex items-center justify-between gap-3">
          <Link href="/home" className="w-fit rounded-xl">
            <Wordmark compact />
          </Link>
          <div className="flex items-center gap-2">
            {back ? (
              <Link
                href={back.href}
                className="text-primary-strong hover:bg-primary-soft flex min-h-12 items-center gap-1.5 rounded-xl px-2 font-semibold"
              >
                <ArrowLeft aria-hidden className="size-5" />
                {back.label}
              </Link>
            ) : null}
            <ThemeToggle />
          </div>
        </div>
        <header>
          <h1 className="font-display [&_svg]:text-primary flex items-center gap-2 text-3xl font-bold [&_svg]:size-8">
            {icon}
            {title}
          </h1>
          {lead ? <p className="text-muted">{lead}</p> : null}
        </header>
        {body}
      </div>
    </main>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return <div className="bg-wash flex flex-wrap items-center gap-3 rounded-xl p-4">{children}</div>;
}

export function Panel({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const id = `p-${title.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <section
      aria-labelledby={id}
      className="border-line bg-card flex flex-col gap-4 rounded-2xl border-[1.5px] p-4 lg:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={id} className="text-lg font-bold">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Saves text as a file in the browser (CSV export). */
export function downloadText(name: string, text: string, type = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
