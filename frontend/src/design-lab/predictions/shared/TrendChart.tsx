/**
 * A player's expected points over the next gameweeks as one accent line. Hover or focus a
 * gameweek for its fixture and value; the same numbers are listed in the rows under the chart.
 */
import { useState } from "react";

export interface TrendPoint {
  gameweek: number;
  value: number;
  fixture: string;
}

const W = 400;
const H = 132;
const PAD_L = 30; // room for the y labels
const PAD_R = 18;
const PAD_TOP = 12;
const PAD_BOTTOM = 26; // room for the GW labels

export function TrendChart({ points, label }: { points: readonly TrendPoint[]; label: string }) {
  const [hover, setHover] = useState<number | null>(null);
  if (points.length < 2) return null;
  // The y range hugs the player's values (whole points, at least 2 apart) so the trend is visible;
  // both ends are labelled, so a zoomed-in scale is never mistaken for one that starts at 0.
  const values = points.map((p) => p.value);
  let lo = Math.max(0, Math.floor(Math.min(...values) - 0.5));
  const hi = Math.max(Math.ceil(Math.max(...values) + 0.3), lo + 2);
  if (hi - lo < 2) lo = Math.max(0, hi - 2);
  const step = (W - PAD_L - PAD_R) / (points.length - 1);
  const x = (i: number) => PAD_L + i * step;
  const base = H - PAD_BOTTOM;
  const y = (v: number) => base - ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (base - PAD_TOP);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const area = `${line} L${x(points.length - 1).toFixed(1)},${base} L${x(0).toFixed(1)},${base} Z`;
  const shown = hover === null ? null : points[hover];

  return (
    <figure className="m-0">
      <figcaption className="flex h-6 items-baseline justify-between gap-3">
        <span className="ui-caption">Trend, next {points.length} GWs</span>
        <span aria-live="polite" className="text-[13px]">
          {shown && (
            <>
              <span className="ui-num font-semibold text-(--text)">{shown.value.toFixed(1)} xPts</span>{" "}
              <span className="text-(--text-3)">
                GW{shown.gameweek} · {shown.fixture || "blank"}
              </span>
            </>
          )}
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-2 block h-auto w-full overflow-visible"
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
        <path d={area} fill="var(--accent-color)" opacity="0.12" />
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={PAD_TOP - 4} y2={base} stroke="var(--text-3)" strokeWidth="1" />}
        <path d={line} fill="none" stroke="var(--accent-color)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => (
          <g key={p.gameweek}>
            <circle cx={x(i)} cy={y(p.value)} r={hover === i ? 6 : 4} fill="var(--accent-color)" stroke="var(--surface)" strokeWidth="2" />
            <text
              x={x(i)}
              y={H - 6}
              textAnchor="middle"
              fontSize="12"
              fontWeight={hover === i ? 600 : 500}
              fill={hover === i ? "var(--text)" : "var(--text-3)"}
            >
              GW{p.gameweek}
            </text>
            {/* Hit target: the whole column, so the pointer only has to be near the gameweek. */}
            <rect
              x={x(i) - step / 2}
              y={0}
              width={step}
              height={H}
              fill="transparent"
              tabIndex={0}
              aria-label={`GW${p.gameweek} ${p.fixture || "blank"}: ${p.value.toFixed(1)} expected points`}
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
    </figure>
  );
}
