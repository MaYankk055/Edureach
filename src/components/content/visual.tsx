import type { Visual } from "@/lib/content/schemas";

const PRIMARY = "var(--primary)";
const SOFT = "var(--primary-soft)";
const LINE = "var(--muted)";
const CARD = "var(--card)";
const ACCENT = "var(--accent-ink)";

/**
 * Small diagrams drawn from data (a few bytes each, crisp at any size, work offline).
 * The SVG is a single image for screen readers, described by the author's alt text.
 */
export function VisualFigure({ visual, alt }: { visual: Visual; alt: string }) {
  const svg = (() => {
    switch (visual.kind) {
      case "count":
        return <CountSvg groups={visual.groups} shape={visual.shape} />;
      case "fraction":
        return <FractionSvg parts={visual.parts} shaded={visual.shaded} />;
      case "number-line":
        return <NumberLineSvg {...visual} />;
      case "grid":
        return <GridSvg rows={visual.rows} cols={visual.cols} shaded={visual.shaded} />;
    }
  })();
  return (
    <div role="img" aria-label={alt} className="flex justify-center">
      {svg}
    </div>
  );
}

function CountSvg({ groups, shape }: { groups: number[]; shape: "dot" | "square" | "star" }) {
  const cell = 22;
  const pad = 8;
  const gap = 12;
  const maxWidth = 340;
  let x = 0;
  let y = 0;
  let rowHeight = 0;
  const boxes: { x: number; y: number; w: number; h: number; n: number }[] = [];
  for (const n of groups) {
    const cols = Math.max(1, Math.min(5, n));
    const rows = Math.max(1, Math.ceil(n / 5));
    const w = cols * cell + pad * 2;
    const h = rows * cell + pad * 2;
    if (x > 0 && x + w > maxWidth) {
      x = 0;
      y += rowHeight + gap;
      rowHeight = 0;
    }
    boxes.push({ x, y, w, h, n });
    x += w + gap;
    rowHeight = Math.max(rowHeight, h);
  }
  const width = Math.max(...boxes.map((b) => b.x + b.w));
  const height = y + rowHeight;
  return (
    <svg
      viewBox={`-2 -2 ${width + 4} ${height + 4}`}
      width={width + 4}
      className="h-auto max-w-full"
    >
      {boxes.map((b, gi) => (
        <g key={gi}>
          {groups.length > 1 ? (
            <rect
              x={b.x}
              y={b.y}
              width={b.w}
              height={b.h}
              rx={10}
              fill={SOFT}
              stroke={LINE}
              strokeOpacity={0.35}
            />
          ) : null}
          {Array.from({ length: b.n }, (_, i) => {
            const cx = b.x + pad + (i % 5) * cell + cell / 2;
            const cy = b.y + pad + Math.floor(i / 5) * cell + cell / 2;
            if (shape === "square")
              return (
                <rect key={i} x={cx - 8} y={cy - 8} width={16} height={16} rx={3} fill={PRIMARY} />
              );
            if (shape === "star") return <path key={i} d={starPath(cx, cy, 9, 4)} fill={ACCENT} />;
            return <circle key={i} cx={cx} cy={cy} r={8} fill={PRIMARY} />;
          })}
        </g>
      ))}
    </svg>
  );
}

function starPath(cx: number, cy: number, outer: number, inner: number) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? inner : outer;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
  }
  return `M${pts.join("L")}Z`;
}

function FractionSvg({ parts, shaded }: { parts: number; shaded: number }) {
  const width = 300;
  const h = 52;
  const w = width / parts;
  return (
    <svg viewBox={`-2 -2 ${width + 4} ${h + 4}`} width={width + 4} className="h-auto max-w-full">
      {Array.from({ length: parts }, (_, i) => (
        <rect
          key={i}
          x={i * w}
          y={0}
          width={w}
          height={h}
          fill={i < shaded ? PRIMARY : CARD}
          stroke={LINE}
          strokeWidth={2}
        />
      ))}
    </svg>
  );
}

function NumberLineSvg({
  from,
  to,
  marks,
  jumps,
}: {
  from: number;
  to: number;
  marks: number[];
  jumps: { from: number; to: number }[];
}) {
  const width = 340;
  const left = 14;
  const right = 14;
  const lineY = 74;
  const span = Math.max(1, to - from);
  const step = span <= 20 ? 1 : span <= 50 ? 5 : 10;
  const labelEvery = span <= 12 ? 1 : span <= 20 ? 2 : step;
  const px = (v: number) => left + ((v - from) / span) * (width - left - right);
  const ticks: number[] = [];
  for (let v = Math.ceil(from / step) * step; v <= to; v += step) ticks.push(v);
  return (
    <svg viewBox={`0 0 ${width} 100`} width={width} className="h-auto max-w-full">
      <defs>
        <marker
          id="nl-arrow"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M0,0 L10,5 L0,10 z" fill={ACCENT} />
        </marker>
      </defs>
      <line
        x1={left - 8}
        x2={width - right + 8}
        y1={lineY}
        y2={lineY}
        stroke={LINE}
        strokeWidth={2}
      />
      {ticks.map((v) => (
        <g key={v}>
          <line
            x1={px(v)}
            x2={px(v)}
            y1={lineY - 6}
            y2={lineY + 6}
            stroke={LINE}
            strokeWidth={v === 0 ? 2.5 : 1.5}
          />
          {v % labelEvery === 0 || marks.includes(v) ? (
            <text x={px(v)} y={lineY + 22} textAnchor="middle" fontSize={12} fill="var(--ink)">
              {v < 0 ? `−${-v}` : v}
            </text>
          ) : null}
        </g>
      ))}
      {jumps.map((j, i) => {
        const x1 = px(j.from);
        const x2 = px(j.to);
        const lift = Math.min(54, 18 + Math.abs(x2 - x1) / 4);
        return (
          <path
            key={i}
            d={`M${x1},${lineY - 8} Q${(x1 + x2) / 2},${lineY - 8 - lift} ${x2},${lineY - 8}`}
            fill="none"
            stroke={ACCENT}
            strokeWidth={2.5}
            markerEnd="url(#nl-arrow)"
          />
        );
      })}
      {marks.map((m) => (
        <circle key={m} cx={px(m)} cy={lineY} r={6} fill={PRIMARY} />
      ))}
    </svg>
  );
}

function GridSvg({ rows, cols, shaded }: { rows: number; cols: number; shaded: number }) {
  const cell = Math.min(28, Math.floor(300 / Math.max(rows, cols)));
  const w = cols * cell;
  const h = rows * cell;
  return (
    <svg viewBox={`-2 -2 ${w + 4} ${h + 4}`} width={w + 4} className="h-auto max-w-full">
      {Array.from({ length: rows * cols }, (_, i) => (
        <rect
          key={i}
          x={(i % cols) * cell}
          y={Math.floor(i / cols) * cell}
          width={cell}
          height={cell}
          fill={i < shaded ? SOFT : CARD}
          stroke={i < shaded ? PRIMARY : LINE}
          strokeOpacity={i < shaded ? 1 : 0.5}
          strokeWidth={1.5}
        />
      ))}
      <rect x={0} y={0} width={w} height={h} fill="none" stroke={PRIMARY} strokeWidth={2.5} />
    </svg>
  );
}
