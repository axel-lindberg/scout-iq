/**
 * Several players' expected points over the next gameweeks, one line each, so you can see where
 * they cross. Identity never rests on colour alone: each series has its own marker shape and a
 * name at the end of its line. Hover or focus a gameweek for
 * everyone's value there; the comparison table lists the same numbers.
 */
import { useEffect, useRef, useState } from "react";

export interface Series {
  name: string;
  /** One value per gameweek, in `gameweeks` order. */
  values: readonly number[];
  /** What each gameweek's value is against, e.g. "ARS (H)"; "" for a blank. */
  fixtures: readonly string[];
}

/** The first three pass the dataviz validator all-pairs on the dark surface; the 4th is neutral grey. */
const SERIES_COLORS = ["#0a84ff", "#e76624", "#00a888", "#c7c7cc"] as const;
type MarkerShape = "circle" | "square" | "diamond" | "triangle";
const SERIES_SHAPES: readonly MarkerShape[] = ["circle", "square", "diamond", "triangle"];

function Marker({ shape, x, y, r, fill, stroke }: { shape: MarkerShape; x: number; y: number; r: number; fill: string; stroke?: string }) {
  const common = { fill, stroke: stroke ?? "none", strokeWidth: stroke ? 2 : 0 };
  if (shape === "circle") return <circle cx={x} cy={y} r={r} {...common} />;
  if (shape === "square") return <rect x={x - r * 0.9} y={y - r * 0.9} width={r * 1.8} height={r * 1.8} rx={1.5} {...common} />;
  if (shape === "diamond") return <path d={`M${x},${y - r * 1.2} L${x + r * 1.2},${y} L${x},${y + r * 1.2} L${x - r * 1.2},${y} Z`} {...common} />;
  return <path d={`M${x},${y - r * 1.15} L${x + r * 1.15},${y + r * 0.85} L${x - r * 1.15},${y + r * 0.85} Z`} {...common} />;
}

/** A small key swatch: the series' line style with its marker. */
export function SeriesKey({ index }: { index: number }) {
  const color = SERIES_COLORS[index % SERIES_COLORS.length] ?? "#c7c7cc";
  const shape = SERIES_SHAPES[index % SERIES_SHAPES.length] ?? "circle";
  return (
    <svg viewBox="0 0 28 12" width="28" height="12" aria-hidden="true" className="shrink-0">
      <line x1="1" x2="27" y1="6" y2="6" stroke={color} strokeWidth="2" />
      <Marker shape={shape} x={14} y={6} r={3.6} fill={color} />
    </svg>
  );
}

const PAD_L = 30;
const PAD_R = 84; // room for the end labels
const PAD_TOP = 14;
const PAD_BOTTOM = 28;

export function MultiTrendChart({ gameweeks, series, label }: { gameweeks: readonly number[]; series: readonly Series[]; label: string }) {
  const [hover, setHover] = useState<number | null>(null);
  // Draw at the real width so text keeps its size on a phone (a fixed viewBox would shrink it).
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(880);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => {
      if (e) setW(Math.max(300, Math.round(e.contentRect.width)));
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
    };
  }, []);
  const H = W < 560 ? 170 : 180;
  if (gameweeks.length < 2 || series.length === 0) return null;
  const all = series.flatMap((s) => s.values);
  let lo = Math.max(0, Math.floor(Math.min(...all) - 0.5));
  const hi = Math.max(Math.ceil(Math.max(...all) + 0.3), lo + 2);
  if (hi - lo < 2) lo = Math.max(0, hi - 2);
  const step = (W - PAD_L - PAD_R) / (gameweeks.length - 1);
  const x = (i: number) => PAD_L + i * step;
  const base = H - PAD_BOTTOM;
  const y = (v: number) => base - ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (base - PAD_TOP);
  const last = gameweeks.length - 1;

  // End labels: at each line's last value, nudged apart so they never overlap (14px min gap).
  const ends = series.map((s, k) => ({ k, y: y(s.values[last] ?? 0) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) {
    const prev = ends[i - 1];
    const cur = ends[i];
    if (prev && cur && cur.y - prev.y < 14) cur.y = prev.y + 14;
  }
  const labelY = new Map(ends.map((e) => [e.k, e.y]));

  return (
    <figure className="m-0">
      <figcaption className="flex min-h-6 flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="ui-caption">Expected points, next {gameweeks.length} GWs</span>
        <span aria-live="polite" className="flex flex-wrap gap-x-3 text-[13px]">
          {hover !== null && (
            <>
              <span className="text-(--text-3)">GW{gameweeks[hover]}</span>
              {series.map((s, k) => (
                <span key={s.name} className="inline-flex items-center gap-1.5">
                  <SeriesKey index={k} />
                  <span className="text-(--text-2)">{s.name}</span>
                  <span className="ui-num font-semibold text-(--text)">{(s.values[hover] ?? 0).toFixed(1)}</span>
                </span>
              ))}
            </>
          )}
        </span>
      </figcaption>
      <div ref={box}>
      <svg
        viewBox={`0 0 ${String(W)} ${String(H)}`}
        className="mt-3 block h-auto w-full overflow-visible"
        role="group"
        aria-label={label}
        onPointerLeave={() => {
          setHover(null);
        }}
      >
        <line x1={PAD_L} x2={W - PAD_R} y1={base} y2={base} stroke="var(--border-3)" strokeWidth="1" />
        <line x1={PAD_L} x2={W - PAD_R} y1={PAD_TOP} y2={PAD_TOP} stroke="var(--divider)" strokeWidth="1" />
        {[lo, hi].map((v) => (
          <text key={v} x={PAD_L - 10} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--text-3)" className="ui-num">
            {v}
          </text>
        ))}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={PAD_TOP - 4} y2={base} stroke="var(--text-3)" strokeWidth="1" />}
        {series.map((s, k) => {
          const color = SERIES_COLORS[k % SERIES_COLORS.length] ?? "#c7c7cc";
          const shape = SERIES_SHAPES[k % SERIES_SHAPES.length] ?? "circle";
          const d = gameweeks.map((_, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(s.values[i] ?? 0).toFixed(1)}`).join(" ");
          return (
            <g key={s.name}>
              <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
              {gameweeks.map((gw, i) => (
                <Marker key={gw} shape={shape} x={x(i)} y={y(s.values[i] ?? 0)} r={hover === i ? 5.5 : 4} fill={color} stroke="var(--surface)" />
              ))}
              <text x={x(last) + 12} y={(labelY.get(k) ?? 0) + 4} fontSize="12" fontWeight="600" fill="var(--text-2)">
                {s.name.length > 12 ? `${s.name.slice(0, 11)}…` : s.name}
              </text>
            </g>
          );
        })}
        {gameweeks.map((gw, i) => (
          <g key={gw}>
            <text x={x(i)} y={H - 6} textAnchor="middle" fontSize="12" fontWeight={hover === i ? 600 : 500} fill={hover === i ? "var(--text)" : "var(--text-3)"}>
              GW{gw}
            </text>
            <rect
              x={x(i) - step / 2}
              y={0}
              width={step}
              height={H}
              fill="transparent"
              tabIndex={0}
              aria-label={`GW${String(gw)}: ${series.map((s) => `${s.name} ${(s.values[i] ?? 0).toFixed(1)}${s.fixtures[i] ? ` v ${s.fixtures[i] ?? ""}` : ", blank"}`).join("; ")}`}
              className="outline-none"
              onPointerEnter={() => {
                setHover(i);
              }}
              onFocus={() => {
                setHover(i);
              }}
              onBlur={() => {
                setHover(null);
              }}
            />
          </g>
        ))}
      </svg>
      </div>
    </figure>
  );
}
