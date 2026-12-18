import { useId, type ReactNode } from "react";
import { SHIRT_ASPECT, kitFor, type Collar, type Kit, type Pattern } from "../lib/kits";

interface Props {
  /** FPL team code (not the team id); null/undefined, or a club without a kit, shows the plain shirt. */
  teamCode: number | null | undefined;
  isGoalkeeper?: boolean;
  /** Displayed width in px. Override the width with `className`. */
  size?: number;
  className?: string;
}

// Geometry in a 110 x 145 box. The body's neckline depends on the collar.
const NECK = { crew: "C66 16 44 16 40 6", v: "L55 21 L40 6", polo: "C66 13 44 13 40 6" } as const;
const bodyPath = (collar: Collar["style"]) =>
  `M40 6 L23 11 C24.5 22 25.5 35 26 48 C27 80 26.5 110 24 139 Q55 144 86 139 C83.5 110 83 80 84 48 C84.5 35 85.5 22 87 11 L70 6 ${NECK[collar]} Z`;
/** The right-hand copy of a left-hand path (absolute commands only: every number pair is x y). */
function mirror(d: string): string {
  let i = 0;
  return d.replace(/-?\d+(\.\d+)?/g, (n) => (i++ % 2 === 0 ? String(Math.round((110 - Number(n)) * 100) / 100) : n));
}
const pair = (left: string): [string, string] => [left, mirror(left)];

// Sleeves: a rounded shoulder; long sleeves taper from the armpit to a slightly curved cuff, leaving a
// gap beside the body like an arm hanging a little away from it.
const SLEEVES = {
  short: pair("M23 11 C15 12.5 10 16 8 22 L0 55 L18 63 L26 48 C25.5 35 24.5 22 23 11 Z"),
  long: pair("M23 11 C13 12.5 7 20 5.5 34 L2 124 Q8.5 127.5 15 127 C17 100 21 70 26 48 C25.5 35 24.5 22 23 11 Z"),
} as const;
/** Cuff band and its trim line, drawn along the sleeve's end and clipped to the sleeve. */
const CUFF = {
  short: { band: pair("M-4.7 50.7 L24.3 63.6"), trim: pair("M-3.7 48.6 L25.2 61.5"), width: 4 },
  long: { band: pair("M-3.3 120.4 Q8.5 124.4 21.4 123.6"), trim: pair("M-2.7 117.4 Q8.5 121.4 22 120.6"), width: 5 },
} as const;
const SHOULDER = {
  short: pair("M43 9.5 L24 14 C17 15 13 18 11 24 L3.5 52"),
  long: pair("M43 9.5 L24 14 C15.5 15.5 10.5 22 9 34 L7 74"),
} as const;
const SEAMS = {
  short: pair("M23 11 C24.5 22 25.5 35 26 48").join(" "),
  long: pair("M23 11 C24.5 22 25.5 35 26 48").join(" "),
} as const;
const COLLAR_SHADOW = {
  crew: "M40.5 9 C45 19 65 19 69.5 9",
  v: "M40.5 9.5 L55 24.5 L69.5 9.5",
  polo: "M45 21.5 L55 18.5 L65 21.5",
} as const;
const SIDE_PANELS = {
  both: ["M26 46 L34 52 L33 139.6 L24 139 Z", "M84 46 L76 52 L77 139.6 L86 139 Z"],
  right: ["M84.5 62 C79 90 76 118 79 140.5 L86 139 Z"],
} as const;
const PIPING = "M31 10 C30 40 31 80 28 139.5 M79 10 C80 40 79 80 82 139.5";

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

/** The shapes of one pattern, in the full 110 x 145 box (the caller clips them). */
function patternShapes(p: Pattern, uid: string, seed: string): ReactNode {
  switch (p.type) {
    case "stripes": {
      const [main, other] = p.colors;
      const cw = p.centerWidth ?? p.width;
      const xs: { x: number; w: number }[] = [{ x: 55 - cw / 2, w: cw }];
      for (let x = 55 + cw / 2 + p.width; x < 112; x += 2 * p.width) {
        xs.push({ x, w: p.width }, { x: 110 - x - p.width, w: p.width });
      }
      return (
        <>
          <rect width="110" height="145" fill={other} />
          {xs.map(({ x, w }) => (
            <rect key={x} x={r1(x)} width={r1(w)} height="145" fill={main} />
          ))}
        </>
      );
    }
    case "pinstripes": {
      const d: string[] = [];
      for (let k = -10; k <= 10; k++) d.push(`M${r1(55 + k * p.gap)} 0 V145`);
      return <path d={d.join(" ")} stroke={p.color} strokeWidth={p.width ?? 0.8} />;
    }
    case "lines": {
      const lines: ReactNode[] = [];
      for (let y = p.from ?? 20, i = 0; y < 145; y += p.gap, i++) {
        lines.push(<path key={y} d={`M0 ${y} H110`} stroke={p.colors[i % p.colors.length]} strokeWidth="1.1" />);
      }
      return <>{lines}</>;
    }
    case "sash": {
      // Lines from the upper right to the lower left, offset along their normal.
      const n = p.colors.length;
      return (
        <>
          {p.colors.map((c, i) => {
            const d = (i - (n - 1) / 2) * 2.7;
            const ox = 0.876 * d;
            const oy = 0.483 * d;
            return (
              <path key={i} d={`M${r1(111 + ox)} ${r1(-29 + oy)} L${r1(-1 + ox)} ${r1(174 + oy)}`} stroke={c} strokeWidth="1.7" />
            );
          })}
        </>
      );
    }
    case "zigzag":
      return (
        <>
          <defs>
            <pattern id={`${uid}-zz`} width="9" height="6" patternUnits="userSpaceOnUse">
              <path d="M0 4.5 L2.25 1.5 L4.5 4.5 L6.75 1.5 L9 4.5" fill="none" stroke={p.color} strokeWidth="1.1" />
            </pattern>
          </defs>
          <rect width="110" height="145" fill={`url(#${uid}-zz)`} opacity={p.opacity ?? 0.6} />
        </>
      );
    case "hex":
      return (
        <>
          <defs>
            <pattern
              id={`${uid}-hex`}
              width="8.66"
              height="15"
              patternUnits="userSpaceOnUse"
              patternTransform="scale(1.5)"
            >
              <path
                d="M4.33 0 L8.66 2.5 V7.5 L4.33 10 L0 7.5 V2.5 Z M4.33 10 V15"
                fill="none"
                stroke={p.color}
                strokeWidth="1.1"
              />
            </pattern>
          </defs>
          <rect width="110" height="145" fill={`url(#${uid}-hex)`} />
        </>
      );
    case "shards": {
      const rand = rng(seed);
      return (
        <>
          {Array.from({ length: p.count ?? 24 }, (_, i) => {
            const cx = rand() * 116 - 3;
            const cy = rand() * 150 - 3;
            const r = 5 + rand() * 9;
            const a0 = rand() * Math.PI * 2;
            const pts = [0, 1, 2]
              .map((k) => {
                const a = a0 + k * 2.1 + rand() * 0.6;
                return `${r1(cx + Math.cos(a) * r)},${r1(cy + Math.sin(a) * r)}`;
              })
              .join(" ");
            return <polygon key={i} points={pts} fill={p.colors[Math.floor(rand() * p.colors.length)]} />;
          })}
        </>
      );
    }
    case "speckle": {
      const rand = rng(seed);
      const len = p.length ?? 6;
      const d: string[] = [];
      for (let i = 0; i < (p.count ?? 36); i++) {
        const x = rand() * 110;
        const y = 8 + rand() * 137;
        const l = len * (0.4 + rand() * 0.6);
        const a = -1.05 + (rand() - 0.5) * 0.9;
        d.push(`M${r1(x)} ${r1(y)} l${r1(Math.cos(a) * l)} ${r1(Math.sin(a) * l)}`);
      }
      return (
        <path d={d.join(" ")} stroke={p.color} strokeWidth="0.9" strokeLinecap="round" opacity={p.opacity ?? 0.6} />
      );
    }
    case "mottle": {
      const rand = rng(seed);
      return (
        <>
          <defs>
            <radialGradient id={`${uid}-mt`}>
              <stop offset="0" stopColor={p.color} stopOpacity="0.38" />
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
  }
}

/** Whether a pattern also covers the sleeves (stripes only when asked; prints always; lines never). */
const onSleeves = (p: Pattern) =>
  p.type === "stripes" || p.type === "pinstripes" ? !!p.sleeves : p.type !== "lines";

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

function KitShapes({ kit, long, uid, seed }: { kit: Kit; long: boolean; uid: string; seed: string }) {
  const kind = long ? "long" : "short";
  const body = bodyPath(kit.collar.style);
  const sleeves = SLEEVES[kind];
  const patterns = kit.patterns ?? [];
  const sleevePatterns = patterns.filter(onSleeves);
  const cuff = CUFF[kind];
  const bodyFill = kit.fade ? `url(#${uid}-fade)` : kit.body;
  const sleeveFill = kit.sleeves ?? bodyFill;
  return (
    <>
      <defs>
        <clipPath id={`${uid}-b`}>
          <path d={body} />
        </clipPath>
        <clipPath id={`${uid}-s`}>
          <path d={`${sleeves[0]} ${sleeves[1]}`} />
        </clipPath>
        <clipPath id={`${uid}-all`}>
          <path d={`${body} ${sleeves[0]} ${sleeves[1]}`} />
        </clipPath>
        {kit.fade && (
          <linearGradient id={`${uid}-fade`} x1="0" y1="12" x2="0" y2="142" gradientUnits="userSpaceOnUse">
            <stop offset="0.25" stopColor={kit.body} />
            <stop offset="1" stopColor={kit.fade} />
          </linearGradient>
        )}
        {/* Light: the body's sides and each sleeve's edges fall away, the upper chest catches light. */}
        <linearGradient id={`${uid}-shade`}>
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
        <radialGradient id={`${uid}-glow`} cx="0.42" cy="0.22" r="0.6">
          <stop offset="0" stopColor="#fff" stopOpacity="0.14" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-hem`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.75" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.16" />
        </linearGradient>
      </defs>

      <g clipPath={`url(#${uid}-s)`}>
        <rect width="110" height="145" fill={sleeveFill} />
        {sleevePatterns.map((p, i) => (
          <g key={i}>{patternShapes(p, `${uid}-s${i}`, `${seed}-${i}`)}</g>
        ))}
        {kit.cuff && <path d={cuff.band.join(" ")} stroke={kit.cuff} strokeWidth={cuff.width} />}
        {kit.cuffTrim && <path d={cuff.trim.join(" ")} stroke={kit.cuffTrim} strokeWidth="1" />}
      </g>

      <g clipPath={`url(#${uid}-b)`}>
        <rect width="110" height="145" fill={bodyFill} />
        {patterns.map((p, i) => (
          <g key={i}>{patternShapes(p, `${uid}-b${i}`, `${seed}-${i}`)}</g>
        ))}
        {kit.sidePanels &&
          SIDE_PANELS[kit.sidePanels.side ?? "both"].map((d) => <path key={d} d={d} fill={kit.sidePanels?.color} />)}
        {kit.piping && <path d={PIPING} fill="none" stroke={kit.piping} strokeWidth="1" />}
      </g>

      <g clipPath={`url(#${uid}-all)`}>
        {kit.shoulder && (
          <path
            d={SHOULDER[kind].join(" ")}
            fill="none"
            stroke={kit.shoulder.color}
            strokeWidth={kit.shoulder.width ?? 3}
            strokeLinejoin="round"
          />
        )}
        <path d={body} fill={`url(#${uid}-shade)`} />
        <path d={body} fill={`url(#${uid}-glow)`} />
        <path d={body} fill={`url(#${uid}-hem)`} />
        {sleeves.map((d) => (
          <path key={d} d={d} fill={`url(#${uid}-arm)`} />
        ))}
        {/* The collar's shadow on the chest, and the seams. */}
        <path d={COLLAR_SHADOW[kit.collar.style]} fill="none" stroke="rgb(0 0 0 / 0.14)" strokeWidth="2.4" />
        <path d={SEAMS[kind]} fill="none" stroke="rgb(0 0 0 / 0.25)" strokeWidth="0.9" />
      </g>

      <CollarShapes collar={kit.collar} body={kit.body} />
      <path
        d={`${body} ${sleeves[0]} ${sleeves[1]}`}
        fill="none"
        stroke="rgb(0 0 0 / 0.35)"
        strokeWidth="1"
        strokeLinejoin="round"
      />
    </>
  );
}

/** A plain grey shirt: when there's no team code or we haven't drawn that club's kit. */
function PlainShapes() {
  return (
    <path
      d="M38 8 L20 14 L2 40 L18 56 L26 48 L26 138 L84 138 L84 48 L92 56 L108 40 L90 14 L72 8 C68 18 42 18 38 8 Z"
      fill="#c4cac2"
      stroke="#8d958b"
      strokeWidth="3"
      strokeLinejoin="round"
    />
  );
}

/** A team's shirt, drawn from `lib/kits.ts` (decorative: the player's name is always shown next to it). */
export function Shirt({ teamCode, isGoalkeeper = false, size = 40, className = "" }: Props) {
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
      {kit ? <KitShapes kit={kit} long={isGoalkeeper} uid={uid} seed={`${teamCode}${isGoalkeeper ? "gk" : ""}`} /> : <PlainShapes />}
    </svg>
  );
}
