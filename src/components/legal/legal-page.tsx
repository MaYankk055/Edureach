import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/ui/logo";

/** Plain reading layout for policy pages (server component, fully static). */
export function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <main className="bg-bg flex flex-1 flex-col">
      <article className="mx-auto flex w-full max-w-[40rem] flex-col gap-4 px-5 py-8 leading-relaxed [&_h2]:mt-4 [&_h2]:text-xl [&_h2]:font-bold [&_li]:ml-5 [&_li]:list-disc">
        <Link href="/" className="w-fit rounded-xl" aria-label="EduReach AI home">
          <Wordmark compact />
        </Link>
        <h1 className="font-display text-3xl font-bold">{title}</h1>
        <p className="bg-accent-soft text-accent-ink rounded-xl p-3 text-sm">
          Draft for the pilot, last updated {updated}. It must be reviewed by a qualified person
          before use with real schools. Hindi and Gujarati versions will follow after review.
        </p>
        {children}
      </article>
    </main>
  );
}
