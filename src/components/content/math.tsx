"use client";

import { Fragment, useMemo } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { plainMath } from "@/lib/ai/math-text";

/**
 * Formulas in lesson text. Authors write LaTeX between single dollar signs: `$x^2 + 3x = 0$`.
 * KaTeX is bundled (no CDN), so formulas render offline. A pair of $ counts as maths only when
 * the inside doesn't start or end with a space, so "₹5" style money text is never touched.
 */
const MATH = /\$(\S(?:[^$\n]*?\S)?)\$/g;

function render(tex: string, display: boolean): string {
  return katex.renderToString(tex, {
    displayMode: display,
    throwOnError: false, // a typo shows the source in red instead of breaking the lesson
    output: "htmlAndMathml", // MathML for screen readers
    strict: "ignore",
  });
}

/** A run of text with inline formulas. */
export function InlineMath({ text }: { text: string }) {
  const parts = useMemo(() => text.split(MATH), [text]);
  if (parts.length === 1) return <>{text}</>;
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <span key={i} dangerouslySetInnerHTML={{ __html: render(p, false) }} />
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  );
}

/** A displayed formula (lesson `math` block). */
export function MathBlock({ tex }: { tex: string }) {
  const html = useMemo(() => render(tex, true), [tex]);
  return (
    <div className="overflow-x-auto py-1 text-lg" dangerouslySetInnerHTML={{ __html: html }} />
  );
}

/** Text for read-aloud and plain contexts: formulas become symbols (x², ÷, √). */
export function speakable(text: string): string {
  return plainMath(text);
}
