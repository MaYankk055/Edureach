import Image from "next/image";

/**
 * Phase 0 placeholder. Replaced by the real welcome / sign-in flow in Phase 1.
 */
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-6 px-6 py-16 text-center">
      <div className="flex items-center gap-3">
        <Image src="/brand/logo-mark.svg" alt="" width={56} height={56} priority />
        <span className="font-display text-peacock-strong text-4xl font-bold">
          EduReach{" "}
          <span className="bg-haldi-soft text-haldi-ink rounded-lg px-1.5 align-middle text-2xl">
            AI
          </span>
        </span>
      </div>
      <h1 className="font-display text-3xl leading-tight font-bold">
        Learn anywhere. Even offline.
      </h1>
      <p className="text-muted text-lg leading-relaxed">
        Free lessons, practice and an AI study helper for Grades 1–12, in English, हिन्दी and ગુજરાતી.
        We are building it now.
      </p>
      <p className="border-line bg-card text-muted rounded-2xl border px-4 py-2 text-sm">
        Phase 0 · planning complete
      </p>
    </main>
  );
}
