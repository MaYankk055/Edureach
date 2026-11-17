import Link from "next/link";
import type { ReactNode } from "react";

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
    <main className="bg-page flex flex-1 flex-col">
      <article className="mx-auto flex w-full max-w-[38rem] flex-col gap-4 px-5 py-8 [&_h2]:mt-4 [&_h2]:text-xl [&_h2]:font-bold [&_li]:ml-5 [&_li]:list-disc">
        <Link href="/" className="text-ink w-fit font-semibold underline">
          EduReach
        </Link>
        <h1 className="text-3xl font-bold">{title}</h1>
        <p className="border-kraft bg-kraft-soft rounded-lg border-2 p-3 text-sm">
          Draft for the pilot, last updated {updated}. It must be reviewed by a qualified person
          before use with real schools. Hindi and Gujarati versions will follow after review.
        </p>
        {children}
      </article>
    </main>
  );
}
