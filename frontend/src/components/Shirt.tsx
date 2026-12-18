import { memo, useId, type ReactNode } from "react";
import { SHIRT_ASPECT, kitFor, type Collar, type Kit, type Pattern, type ShoulderLine } from "../lib/kits";

interface Props {
  /** FPL team code (not the team id); null/undefined, or a club without a kit, shows the plain shirt. */
  teamCode: number | null | undefined;
  isGoalkeeper?: boolean;
  /** Displayed width in px. Override the width with `className`. */
  size?: number;
  className?: string;
}

// Geometry in a 110 x 145 box (centre line x = 55), measured from FPL's kit renders and made
// symmetric: one smooth curve from the neck over the shoulder, sleeves over the body's sides, a hem
// with rounded corners. Left-hand shapes are written out; `pair` adds the mirrored right-hand copy.

type Pt = [number, number];
const r2 = (n: number) => Math.round(n * 100) / 100;

/** The right-hand copy of a left-hand path (absolute commands only: every number pair is x y). */
function mirror(d: string): string {
  let i = 0;
  return d.replace(/-?\d+(\.\d+)?/g, (n) => (i++ % 2 === 0 ? String(r2(110 - Number(n))) : n));
}
const pair = (left: string): [string, string] => [left, mirror(left)];
const polyline = (pts: Pt[]) => `M${pts.map(([x, y]) => `${r2(x)} ${r2(y)}`).join(" L")}`;

/** Points along a cubic Bézier (without its start point). */
function cubic(p0: Pt, p1: Pt, p2: Pt, p3: Pt, n = 12): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const t = (i + 1) / n;
    const u = 1 - t;
    const a = u * u * u;
    const b = 3 * u * u * t;
    const c = 3 * u * t * t;
    const d = t * t * t;
    return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]];
  });
}

/** A polyline moved sideways by `d`: positive is to the right of its direction of travel. */
function offsetLine(pts: Pt[], d: number): Pt[] {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)] ?? p;
    const b = pts[Math.min(pts.length - 1, i + 1)] ?? p;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const tx = (b[0] - a[0]) / len;
    const ty = (b[1] - a[1]) / len;
    return [p[0] - ty * d, p[1] + tx * d];
  });
}

// The shoulder curve is split where the sleeve's seam starts (23.8, 14.4); the seam runs down to the
// armpit (24, 50), under the sleeve.
const SHOULDER_IN = "C35 7.75 29 10.5 23.8 14.4";
const SEAM_DOWN = "C25 25 25 40 24 50";
const SEAM_UP = "C25 40 25 25 23.8 14.4";
const SHOULDER_OUT = "C18.6 18.4 14.25 23.5 12.5 30";
const NECK = { crew: "C66 16 44 16 40 6", v: "L55 21 L40 6", polo: "C66 13 44 13 40 6" } as const;
const bodyPath = (collar: Collar["style"]) =>
  `M40 6 ${SHOULDER_IN} ${SEAM_DOWN} L23 132 C23.5 138 33 140.5 55 143 ` +
  `C77 140.5 86.5 138 87 132 L86 50 C85 40 85 25 86.2 14.4 C81 10.5 75 7.75 70 6 ${NECK[collar]} Z`;

const SLEEVES = {
  // Broad shoulders and a sleeve angled out from the body, with a small notch under the arm.
  short: pair(`M23.8 14.4 C16.5 17.5 10.5 21 7.5 28 L1 55 L19.5 62 L24 50 ${SEAM_UP} Z`),
  // Lies against the body to the waist, then the forearm comes away from it a little, keeping its
  // width down to a straight cuff.
  long: pair(
    `M23.8 14.4 ${SHOULDER_OUT} C11 50 10 85 5 125.5 L17 127.5 C18.5 115 21 106 23.5 100 L24 50 ${SEAM_UP} Z`,
  ),
} as const;

/** The cuff's edge on the left sleeve, outer corner first. */
const CUFF_EDGE: Record<"short" | "long", [Pt, Pt]> = {
  short: [
    [1, 55],
    [19.5, 62],
  ],
  long: [
    [5, 125.5],
    [17, 127.5],
  ],
};
const CUFF_WIDTH = { short: 4, long: 5 } as const;
/** A line parallel to the cuff's edge, `d` up the sleeve from it, long enough to cross the sleeve. */
function cuffLine(kind: "short" | "long", d: number): [string, string] {
  const [[x0, y0], [x1, y1]] = CUFF_EDGE[kind];
  const len = Math.hypot(x1 - x0, y1 - y0);
  const tx = (x1 - x0) / len;
  const ty = (y1 - y0) / len;
  const nx = ty * d;
  const ny = -tx * d; // into the sleeve
  const e = 6;
  return pair(`M${r2(x0 + nx - tx * e)} ${r2(y0 + ny - ty * e)} L${r2(x1 + nx + tx * e)} ${r2(y1 + ny + ty * e)}`);
}

/** The middle of the shoulder band: just inside the shoulder line, from the collar down the sleeve. */
const SHOULDER_PTS: Record<"short" | "long", Pt[]> = (() => {
  const start: Pt = [42.5, 8.6];
  const top = [...cubic(start, [36, 10.6], [30.5, 13], [25.5, 16.5])];
  return {
    short: [start, ...top, ...cubic([25.5, 16.5], [18.5, 19.5], [12.8, 23], [10, 29.5]), [5, 50]],
    long: [
      start,
      ...top,
      ...cubic([25.5, 16.5], [20.5, 20], [16.5, 25], [14.7, 32]),
      ...cubic([14.7, 32], [13.6, 45], [13.2, 58], [12.9, 70]),
    ],
  };
})();
/** A shoulder line `offset` towards the body (the left path runs outward, so "in" is its left). */
const shoulderLine = (kind: "short" | "long", offset: number) => pair(polyline(offsetLine(SHOULDER_PTS[kind], -offset)));

const COLLAR_SHADOW = {
  crew: "M40.5 9 C45 19 65 19 69.5 9",
  v: "M40.5 9.5 L55 24.5 L69.5 9.5",
  polo: "M45 21.5 L55 18.5 L65 21.5",
} as const;
const SIDE_PANELS = {
  both: pair("M22 48 L32 54 L31 145 L20 145 Z"),
  right: ["M87 64 C80.5 92 77.5 118 80.5 145 L90 145 Z"],
} as const;
/** Raglan sleeves: the sleeve colour from the collar down to the armpit. */
const RAGLAN = pair(`M40 6 ${SHOULDER_IN} ${SEAM_DOWN} L27 50 C29 34 34 18 43.5 9.2 Z`).join(" ");
/** Along the sleeve seam, from the shoulder to below the armpit. */
const SEAM_BAND = pair("M24.2 13.8 C25.6 25 26 40 25.2 60").join(" ");
/** Piping: the sleeve seam, then down the side of the body. */
const PIPING = pair("M24.2 13.8 C25.6 25 26 40 25.6 52 L25 140").join(" ");

/** A small seeded random generator, so scattered prints look the same on every render. */
function rng(seed: string) {
  let a = 0;
  for (const ch of seed) a = (Math.imul(a, 31) + ch.charCodeAt(0)) | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Rectangles for bars at [from, to] distances from the centre line, on both sides. */
function mirroredBars(bars: [number, number][], color: string): ReactNode {
  return bars.flatMap(([from, to], i) =>
    from === 0
      ? [<rect key={i} x={r2(55 - to)} width={r2(2 * to)} height="145" fill={color} />]
      : [
          <rect key={`${i}l`} x={r2(55 - to)} width={r2(to - from)} height="145" fill={color} />,
          <rect key={`${i}r`} x={r2(55 + from)} width={r2(to - from)} height="145" fill={color} />,
        ],
  );
}

/** A random triangle around (cx, cy). */
function triangle(rand: () => number, cx: number, cy: number, r: number) {
  const a0 = rand() * Math.PI * 2;
  return [0, 1, 2]
    .map((k) => {
      const a = a0 + k * 2.1 + rand() * 0.6;
      return `${r1(cx + Math.cos(a) * r)},${r1(cy + Math.sin(a) * r)}`;
    })
    .join(" ");
}

/** The shapes of one pattern, in the full 110 x 145 box (the caller clips them). */
function patternShapes(p: Pattern, uid: string, seed: string, detail: number): ReactNode {
  const n = (count: number) => Math.round(count * detail);
  switch (p.type) {
    case "stripes": {
      // The centred colour's stripes at their distances from the centre line, the other as background.
      const [main, other] = p.colors;
      const [wMain, wOther] = p.widths;
      const bars: [number, number][] = [[0, wMain / 2]];
      for (let d = wMain / 2 + wOther; d < 60; d += Math.max(wMain + wOther, 1)) bars.push([d, d + wMain]);
      return (
        <>
          <rect width="110" height="145" fill={other} />
          {mirroredBars(bars, main)}
        </>
      );
    }
    case "bars":
      return mirroredBars(p.bars, p.color);
    case "pinstripes": {
      const d: string[] = [];
      const off = p.offset ?? 0;
      for (let x = off; x < 60; x += Math.max(p.gap, 0.5)) {
        d.push(`M${r2(55 + x)} 0 V145`);
        if (x > 0) d.push(`M${r2(55 - x)} 0 V145`);
      }
      return <path d={d.join(" ")} stroke={p.color} strokeWidth={p.width ?? 0.8} />;
    }
    case "lines": {
      const lines: ReactNode[] = [];
      for (let y = p.from, i = 0; y < 145; y += Math.max(p.gap, 0.5), i++) {
        lines.push(
          <path key={y} d={`M0 ${y} H110`} stroke={p.colors[i % p.colors.length]} strokeWidth={p.width ?? 1.1} />,
        );
      }
      return <>{lines}</>;
    }
    case "sash": {
      const at = (x: number, y: number) => r2(x + (y - p.y) * p.slope);
      return (
        <>
          {p.lines.map(([x0, x1, c], i) => (
            <polygon key={i} points={`${at(x0, -5)},-5 ${at(x1, -5)},-5 ${at(x1, 150)},150 ${at(x0, 150)},150`} fill={c} />
          ))}
        </>
      );
    }
    case "zigzag": {
      const a = p.size ?? 4.5; // period
      const amp = a * 0.35;
      const rowH = a * 1.6;
      const h = rowH * p.colors.length;
      return (
        <>
          <defs>
            <pattern id={`${uid}-zz`} width={r2(a * 2)} height={r2(h)} patternUnits="userSpaceOnUse">
              {p.colors.map((c, i) => {
                const y = rowH * i + rowH / 2;
                const pts = [0, 0.5, 1, 1.5, 2].map((k, j) => `${r2(k * a)} ${r2(y + (j % 2 ? -amp : amp))}`);
                return (
                  <path key={i} d={`M${pts.join(" L")}`} fill="none" stroke={c} strokeWidth={r2(a * 0.3)} />
                );
              })}
            </pattern>
          </defs>
          <rect width="110" height="145" fill={`url(#${uid}-zz)`} opacity={p.opacity ?? 0.6} />
        </>
      );
    }
    case "hex":
      return (
        <>
          <defs>
            <pattern
              id={`${uid}-hex`}
              width="8.66"
              height="15"
              patternUnits="userSpaceOnUse"
              patternTransform={`scale(${p.size ?? 1.5})`}
            >
              <path d="M4.33 0 L8.66 2.5 V7.5 L4.33 10 L0 7.5 V2.5 Z M4.33 10 V15" fill="none" stroke={p.color} strokeWidth="1.1" />
            </pattern>
          </defs>
          <rect width="110" height="145" fill={`url(#${uid}-hex)`} />
        </>
      );
    case "shards": {
      const rand = rng(seed);
      const size = p.size ?? 9;
      return (
        <g opacity={p.opacity ?? 1}>
          {Array.from({ length: n(p.count ?? 24) }, (_, i) => {
            const cx = rand() * 116 - 3;
            const cy = rand() * 150 - 3;
            const pts = triangle(rand, cx, cy, size * (0.55 + rand() * 0.9));
            return <polygon key={i} points={pts} fill={p.colors[Math.floor(rand() * p.colors.length)]} />;
          })}
        </g>
      );
    }
    case "speckle": {
      const rand = rng(seed);
      const len = p.length ?? 6;
      const base = ((p.angle ?? -60) * Math.PI) / 180;
      const d: string[] = [];
      for (let i = 0; i < n(p.count ?? 36); i++) {
        const x = rand() * 110;
        const y = 8 + rand() * 137;
        const l = len * (0.4 + rand() * 0.6);
        const a = base + (rand() - 0.5) * ((p.spread ?? 50) * Math.PI) / 180;
        d.push(`M${r1(x)} ${r1(y)} l${r1(Math.cos(a) * l)} ${r1(Math.sin(a) * l)}`);
      }
      return <path d={d.join(" ")} stroke={p.color} strokeWidth="0.9" strokeLinecap="round" opacity={p.opacity ?? 0.6} />;
    }
    case "mottle": {
      const rand = rng(seed);
      return (
        <>
          <defs>
            <radialGradient id={`${uid}-mt`}>
              <stop offset="0" stopColor={p.color} stopOpacity={p.opacity ?? 0.38} />
              <stop offset="1" stopColor={p.color} stopOpacity="0" />
            </radialGradient>
          </defs>
          {Array.from({ length: 16 }, (_, i) => (
            <ellipse
              key={i}
              cx={r1(rand() * 110)}
              cy={r1(15 + rand() * 130)}
              rx={r1(10 + rand() * 14)}
              ry={r1(7 + rand() * 10)}
              fill={`url(#${uid}-mt)`}
            />
          ))}
        </>
      );
    }
    case "lower": {
      // Denser towards the hem, thinning out at `from`.
      const rand = rng(seed);
      const span = 145 - p.from;
      const yAt = () => p.from + span * Math.sqrt(rand()) - 2;
      const pick = () => p.colors[Math.floor(rand() * p.colors.length)];
      if (p.style === "shards") {
        return (
          <g opacity={p.opacity ?? 0.85}>
            {Array.from({ length: n(80) }, (_, i) => (
              <polygon key={i} points={triangle(rand, rand() * 112 - 1, yAt(), 3 + rand() * 6)} fill={pick()} />
            ))}
          </g>
        );
      }
      const dirs: Pt[] = [
        [1, 0],
        [0, 1],
        [0.7, 0.7],
        [-0.7, 0.7],
        [-1, 0],
        [0, -1],
      ];
      return (
        <g opacity={p.opacity ?? 0.9} fill="none" strokeWidth="1" strokeLinejoin="round">
          {Array.from({ length: n(230) }, (_, i) => {
            let x = rand() * 112 - 1;
            let y = yAt();
            const pts: Pt[] = [[x, y]];
            for (let k = 0; k < 2 + Math.floor(rand() * 4); k++) {
              const [dx, dy] = dirs[Math.floor(rand() * dirs.length)] ?? [1, 0];
              const l = 3 + rand() * 6;
              x += dx * l;
              y += dy * l;
              pts.push([x, Math.max(y, p.from - 2)]);
            }
            return <path key={i} d={polyline(pts)} stroke={pick()} />;
          })}
        </g>
      );
    }
  }
}

const OUTLINE = "rgb(0 0 0 / 0.35)";

/** Whether a pattern also covers the sleeves: stripes, bars and pinstripes when asked, prints unless told not to. */
function onSleeves(p: Pattern): boolean {
  switch (p.type) {
    case "stripes":
    case "bars":
    case "pinstripes":
      return !!p.sleeves;
    case "lines":
      return false;
    case "zigzag":
    case "shards":
    case "speckle":
    case "lower":
      return p.sleeves ?? true;
    case "sash":
      return false;
    case "hex":
    case "mottle":
      return true;
  }
}

/** A darker shade of a #rrggbb colour (the inside of the neck). */
function darken(hex: string, f = 0.7) {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v * f));
  return `rgb(${c.join(",")})`;
}

function CollarShapes({ collar, body }: { collar: Collar; body: string }) {
  const inner = collar.inner ?? darken(body);
  if (collar.style === "polo") {
    return (
      <>
        <path d="M40 6 C44 13 66 13 70 6 C62 2.5 48 2.5 40 6 Z" fill={inner} />
        <path d="M38 6.5 C46 0.8 64 0.8 72 6.5" fill="none" stroke={collar.color} strokeWidth="3" />
        <rect x="53" y="11" width="4" height="11" rx="1" fill={collar.color} />
        <g fill={collar.color} stroke={collar.trim ?? "rgb(0 0 0 / 0.25)"} strokeWidth="0.8" strokeLinejoin="round">
          <path d="M38 5.5 C41 9 47 13 55 14.5 L54.5 18 L46 21 Z" />
          <path d="M72 5.5 C69 9 63 13 55 14.5 L55.5 18 L64 21 Z" />
        </g>
      </>
    );
  }
  const v = collar.style === "v";
  const front = v ? "M40 6 L55 21 L70 6" : "M40 6 C44 16 66 16 70 6";
  const outer = v ? "M40 8.8 L55 24.4 L70 8.8" : "M41.2 7.6 C45 18.5 65 18.5 68.8 7.6";
  return (
    <>
      <path d={`${front} C62 2.5 48 2.5 40 6 Z`} fill={inner} />
      <path d="M40 6 C48 2.5 62 2.5 70 6" fill="none" stroke={collar.color} strokeWidth="2" />
      {collar.trim && <path d={outer} fill="none" stroke={collar.trim} strokeWidth="1.4" />}
      <path d={front} fill="none" stroke={collar.color} strokeWidth="3.2" strokeLinejoin="round" />
    </>
  );
}

function KitShapes({ kit, long, uid, seed, detail }: { kit: Kit; long: boolean; uid: string; seed: string; detail: number }) {
  const kind = long ? "long" : "short";
  const body = bodyPath(kit.collar.style);
  const sleeves = SLEEVES[kind];
  const patterns = kit.patterns ?? [];
  const bodyFill = kit.fade ? `url(#${uid}-fade)` : kit.body;
  const sleeveFill = kit.sleeves ?? bodyFill;
  const shoulderLines: ShoulderLine[] = kit.shoulder ? ([] as ShoulderLine[]).concat(kit.shoulder) : [];
  const shoulder = shoulderLines.map((l, i) => (
    <path
      key={i}
      d={shoulderLine(kind, l.offset ?? 0).join(" ")}
      fill="none"
      stroke={l.color}
      strokeWidth={l.width ?? 3}
      strokeLinejoin="round"
    />
  ));
  // Along the seam: drawn on the body and again on the sleeve, which covers the seam.
  const seamLines = (
    <>
      {kit.seam && <path d={SEAM_BAND} fill="none" stroke={kit.seam.color} strokeWidth={kit.seam.width} />}
      {kit.piping && <path d={PIPING} fill="none" stroke={kit.piping} strokeWidth="1" />}
    </>
  );
  const trims = kit.cuffTrim ? ([] as string[]).concat(kit.cuffTrim) : [];
  const cuffW = CUFF_WIDTH[kind];
  return (
    <>
      <defs>
        {/* Each pattern once; the body and the sleeves both <use> it. */}
        {patterns.map((p, i) => (
          <g key={i} id={`${uid}-p${i}`}>
            {patternShapes(p, `${uid}-p${i}`, `${seed}-${i}`, detail)}
          </g>
        ))}
        <clipPath id={`${uid}-b`}>
          <path d={body} />
        </clipPath>
        <clipPath id={`${uid}-s`}>
          <path d={`${sleeves[0]} ${sleeves[1]}`} />
        </clipPath>
        {kit.fade && (
          <linearGradient id={`${uid}-fade`} x1="0" y1="12" x2="0" y2="142" gradientUnits="userSpaceOnUse">
            <stop offset="0.25" stopColor={kit.body} />
            <stop offset="1" stopColor={kit.fade} />
          </linearGradient>
        )}
        {/* Light: the body's sides and each sleeve's edges fall away, the upper chest catches light. */}
        <linearGradient id={`${uid}-shade`} x1="23" x2="87" y1="0" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#000" stopOpacity="0.3" />
          <stop offset="0.16" stopColor="#000" stopOpacity="0.08" />
          <stop offset="0.4" stopColor="#fff" stopOpacity="0.06" />
          <stop offset="0.7" stopColor="#000" stopOpacity="0.02" />
          <stop offset="0.86" stopColor="#000" stopOpacity="0.1" />
          <stop offset="1" stopColor="#000" stopOpacity="0.32" />
        </linearGradient>
        <linearGradient id={`${uid}-arm`}>
          <stop offset="0" stopColor="#000" stopOpacity="0.3" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0.07" />
          <stop offset="1" stopColor="#000" stopOpacity="0.3" />
        </linearGradient>
        <radialGradient id={`${uid}-glow`} cx="50" cy="38" r="42" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff" stopOpacity="0.14" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-hem`} x1="0" y1="6" x2="0" y2="143" gradientUnits="userSpaceOnUse">
          <stop offset="0.75" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.16" />
        </linearGradient>
      </defs>

      {/* The body first: fill, prints, panels, raglan, trims, light, outline. */}
      <g clipPath={`url(#${uid}-b)`}>
        <rect width="110" height="145" fill={bodyFill} />
        {patterns.map((_, i) => (
          <use key={i} href={`#${uid}-p${i}`} />
        ))}
        {kit.sidePanels &&
          SIDE_PANELS[kit.sidePanels.side ?? "both"].map((d) => <path key={d} d={d} fill={kit.sidePanels?.color} />)}
        {kit.raglan && <path d={RAGLAN} fill={kit.raglan} />}
        {seamLines}
        {shoulder}
        <rect width="110" height="145" fill={`url(#${uid}-shade)`} />
        <rect width="110" height="145" fill={`url(#${uid}-glow)`} />
        <rect width="110" height="145" fill={`url(#${uid}-hem)`} />
        <path d={COLLAR_SHADOW[kit.collar.style]} fill="none" stroke="rgb(0 0 0 / 0.14)" strokeWidth="2.4" />
      </g>
      <path d={body} fill="none" stroke={OUTLINE} strokeWidth="1" strokeLinejoin="round" />

      {/* The sleeves over it, each with its own light. */}
      <g clipPath={`url(#${uid}-s)`}>
        <rect width="110" height="145" fill={sleeveFill} />
        {kit.forearms && long && <rect y="88" width="110" height="57" fill={kit.forearms} />}
        {patterns.map((p, i) => (onSleeves(p) ? <use key={i} href={`#${uid}-p${i}`} /> : null))}
        {kit.cuff && <path d={cuffLine(kind, cuffW / 2).join(" ")} stroke={kit.cuff} strokeWidth={cuffW} />}
        {trims.map((c, i) => (
          <path key={i} d={cuffLine(kind, cuffW + 0.5 + i * 1.5).join(" ")} stroke={c} strokeWidth="0.9" />
        ))}
        {seamLines}
        {shoulder}
        {sleeves.map((d) => (
          <path key={d} d={d} fill={`url(#${uid}-arm)`} />
        ))}
      </g>
      {sleeves.map((d) => (
        <path key={d} d={d} fill="none" stroke={OUTLINE} strokeWidth="1" strokeLinejoin="round" />
      ))}

      <CollarShapes collar={kit.collar} body={kit.body} />
    </>
  );
}

/** The plain grey shirt: no team code, or a club we haven't drawn. */
const PLAIN: Kit = { body: "#c4cac2", collar: { style: "crew", color: "#a9b0a7" }, cuff: "#b5bcb3" };

/**
 * A team's shirt, drawn from `lib/kits.ts` (decorative: the player's name is always shown next to it).
 * Memoised: a list re-renders often (typing in search) and busy prints have hundreds of shapes.
 */
export const Shirt = memo(function Shirt({ teamCode, isGoalkeeper = false, size = 40, className = "" }: Props) {
  const uid = `kit${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const kit = kitFor(teamCode, isGoalkeeper);
  return (
    <svg
      viewBox="0 0 110 145"
      width={size}
      height={Math.round(size * SHIRT_ASPECT)}
      className={`select-none ${className}`}
      aria-hidden="true"
      data-testid={kit ? "shirt" : "shirt-fallback"}
      data-kit={kit ? `${teamCode}${isGoalkeeper ? "_gk" : ""}` : undefined}
    >
      <KitShapes
        kit={kit ?? PLAIN}
        long={!!kit && isGoalkeeper}
        uid={uid}
        seed={`${teamCode}${isGoalkeeper ? "gk" : ""}`}
        detail={size >= 48 ? 1 : 0.45}
      />
    </svg>
  );
});
