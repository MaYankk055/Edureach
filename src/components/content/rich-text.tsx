import { InlineMath, speakable } from "./math";

/**
 * Lesson text: blank lines start paragraphs, `**word**` is bold, `$…$` is a formula (KaTeX).
 * Nothing else is parsed.
 */
export function RichText({ text, className }: { text: string; className?: string }) {
  const paragraphs = text.split(/\n{2,}/);
  return (
    <>
      {paragraphs.map((p, i) => (
        <p key={i} className={className}>
          {p.split(/(\*\*[^*]+\*\*)/g).map((part, j) =>
            part.startsWith("**") && part.endsWith("**") ? (
              <strong key={j} className="text-ink font-bold">
                {part.slice(2, -2)}
              </strong>
            ) : (
              <InlineMath key={j} text={part} />
            ),
          )}
        </p>
      ))}
    </>
  );
}

/** The same text without markup, for read-aloud. */
export function plainText(text: string): string {
  return speakable(text).replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
}
