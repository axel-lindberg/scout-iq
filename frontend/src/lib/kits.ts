/**
 * Our own drawn club kits, drawn by `components/Shirt.tsx`. Each entry follows the club's 2026-27 kit
 * as FPL shows it: colours, stripe layout (which colour is centred, widths in our 110-wide box,
 * measured from FPL's renders), collar, trims and prints. No crests, sponsors or kit-maker marks
 * (those are trademarks): a maker's three shoulder stripes become one plain band, and maker
 * chevrons are left out. Keyed by FPL team *code* (Arsenal = 3), not the team id; a code that isn't
 * here gets the plain grey shirt. Add a club here when it's promoted.
 *
 * Horizontal positions are in a 110 x 145 box whose centre line is x = 55; the body spans x 23-87.
 */

export type Pattern =
  /** Vertical stripes: `colors[0]` centred, `widths` = [its width, the other colour's width]. */
  | { type: "stripes"; colors: [string, string]; widths: [number, number]; sleeves?: boolean }
  /** Bars at [from, to] distances from the centre line, mirrored to both sides. */
  | { type: "bars"; color: string; bars: [number, number][]; sleeves?: boolean }
  /** Thin vertical lines every `gap`, the first `offset` from the centre line. */
  | { type: "pinstripes"; color: string; gap: number; offset?: number; width?: number; sleeves?: boolean }
  /** Thin horizontal lines cycling through `colors` (body only). */
  | { type: "lines"; colors: string[]; gap: number; from: number; width?: number }
  /** A sash of parallel lines: [x from, x to, colour] measured at height `y`, sloping by `slope` (dx per dy). */
  | { type: "sash"; y: number; slope: number; lines: [number, number, string][] }
  /** Rows of zigzags cycling through `colors`; `size` is the zigzag's period. */
  | { type: "zigzag"; colors: string[]; size?: number; opacity?: number; sleeves?: boolean }
  /** A honeycomb of hexagon outlines. */
  | { type: "hex"; color: string; size?: number }
  /** Scattered triangles (a seeded layout, the same every render). */
  | { type: "shards"; colors: string[]; count?: number; size?: number; opacity?: number; sleeves?: boolean }
  /** Scattered short dashes; `angle` in degrees (0 = horizontal, default steep diagonal). */
  | {
      type: "speckle";
      color: string;
      count?: number;
      length?: number;
      opacity?: number;
      angle?: number;
      /** How far the dashes' angles vary, in degrees (default 50). */
      spread?: number;
      sleeves?: boolean;
    }
  /** Soft darker clouds (a tonal print). */
  | { type: "mottle"; color: string; opacity?: number }
  /** A print on the lower part of the shirt, below `from`: a circuit-like maze or shards. */
  | { type: "lower"; style: "maze" | "shards"; colors: string[]; from: number; opacity?: number; sleeves?: boolean };

export interface Collar {
  style: "crew" | "v" | "polo";
  color: string;
  /** An outer ring (crew and v) or the flap edges (polo). */
  trim?: string;
  /** The inside of the back of the neck; defaults to a darker body colour. */
  inner?: string;
}

/** A line along the shoulder; `offset` moves it in (positive) or out from the middle of the band. */
export interface ShoulderLine {
  color: string;
  width?: number;
  offset?: number;
}

export interface Kit {
  body: string;
  /** Sleeve colour; defaults to `body`. */
  sleeves?: string;
  /** Raglan sleeves: this colour reaches up to the collar. */
  raglan?: string;
  /** Long sleeves: colour below the elbow. */
  forearms?: string;
  /** Body colour at the hem: a top-to-bottom fade. */
  fade?: string;
  patterns?: Pattern[];
  collar: Collar;
  cuff?: string;
  /** Thin lines along the cuff band's inner edge, outward first. */
  cuffTrim?: string | string[];
  /** A band (or several lines) over the shoulders and down the top of the sleeve. */
  shoulder?: ShoulderLine | ShoulderLine[];
  /** A band along the sleeve seam, from the shoulder to below the armpit. */
  seam?: { color: string; width: number };
  sidePanels?: { color: string; side?: "both" | "right" };
  /** A thin line along the sleeve seam and down the side. */
  piping?: string;
}

export interface ClubKits {
  home: Kit;
  /** Goalkeeper kit (drawn with long sleeves). */
  gk: Kit;
}

const WHITE = "#f4f4f2";
const BLACK = "#1c1c1e";

export const KITS: Record<number, ClubKits> = {
  // Arsenal: red body, white raglan sleeves with a dark red band, red cuffs.
  3: {
    home: {
      body: "#dc1a27",
      sleeves: WHITE,
      raglan: WHITE,
      collar: { style: "crew", color: "#9b2335" },
      shoulder: { color: "#9b2335", width: 3 },
      cuff: "#c8102e",
    },
    gk: {
      body: "#e2e0dc",
      patterns: [{ type: "lower", style: "maze", colors: ["#a9a69d", "#c3c0b7"], from: 92 }],
      collar: { style: "crew", color: "#d0cec9" },
      shoulder: { color: BLACK, width: 3.5 },
    },
  },
  // Aston Villa: claret, sky-blue polo collar, shoulder band and cuffs.
  7: {
    home: {
      body: "#4a1a2c",
      collar: { style: "polo", color: "#c9d6f0" },
      shoulder: { color: "#c9d6f0", width: 3 },
      cuff: "#a9c6ec",
    },
    gk: {
      body: "#fdf20d",
      patterns: [{ type: "lower", style: "shards", colors: ["#fff8a8", "#e9cb2c", "#fffbd6"], from: 94, opacity: 0.75 }],
      collar: { style: "crew", color: "#fdf20d" },
      shoulder: { color: BLACK, width: 3.5 },
    },
  },
  // Bournemouth: red and black stripes, a black one in the centre (three on the body).
  91: {
    home: {
      body: "#d4252f",
      patterns: [{ type: "stripes", colors: ["#2a2024", "#d4252f"], widths: [9.5, 10], sleeves: true }],
      collar: { style: "crew", color: "#2a2024" },
      cuff: "#2a2024",
      cuffTrim: "#b49a62",
    },
    gk: {
      body: "#7a6cc6",
      patterns: [
        { type: "shards", colors: ["#2aa6a8", "#3cc3b6", "#1d1f3a", "#2aa6a8"], count: 46, size: 11 },
        { type: "speckle", color: "#a8f0d0", count: 22, length: 9, opacity: 0.85 },
      ],
      collar: { style: "crew", color: BLACK },
      cuff: "#6a5fae",
    },
  },
  // Brentford: red and white stripes, a white one in the centre; black and gold collar and cuffs.
  94: {
    home: {
      body: WHITE,
      sleeves: "#cd0c29",
      patterns: [{ type: "stripes", colors: [WHITE, "#cd0c29"], widths: [12.5, 15.5] }],
      collar: { style: "crew", color: BLACK, trim: "#e0a419" },
      cuff: BLACK,
      cuffTrim: "#e0a419",
    },
    gk: {
      body: "#ecb1f5",
      collar: { style: "crew", color: BLACK },
      seam: { color: BLACK, width: 4.5 },
    },
  },
  // Brighton: blue with white pinstripes (none on the centre line), white V collar.
  36: {
    home: {
      body: "#1b63ba",
      patterns: [{ type: "pinstripes", color: "#e8eef8", gap: 8, offset: 4, width: 0.8, sleeves: true }],
      collar: { style: "v", color: WHITE },
      cuff: "#1b63ba",
    },
    gk: {
      body: "#f8458f",
      patterns: [{ type: "zigzag", colors: ["#ff9cc5", "#a95cf0"], size: 7, opacity: 0.95 }],
      collar: { style: "crew", color: WHITE, inner: "#efefef" },
      seam: { color: "#1c1c3a", width: 0.8 },
    },
  },
  // Chelsea: royal blue, blue polo collar, gold piping along the sleeve seams and sides.
  8: {
    home: {
      body: "#1e419c",
      collar: { style: "polo", color: "#1b3a8c", trim: "#e5c43a" },
      piping: "#e5c43a",
      cuff: "#1b3a8c",
    },
    gk: {
      body: "#1a1f22",
      patterns: [{ type: "zigzag", colors: ["#3d4b52"], size: 5, opacity: 1 }],
      collar: { style: "crew", color: "#1a1a1a", inner: "#e8e8e8" },
      cuff: "#111111",
    },
  },
  // Coventry City: sky blue and white stripes, a white one in the centre; navy V collar.
  9: {
    home: {
      body: WHITE,
      patterns: [{ type: "stripes", colors: [WHITE, "#3b7fc4"], widths: [6.8, 7.2], sleeves: true }],
      collar: { style: "v", color: "#1c3a6b" },
      cuff: WHITE,
      cuffTrim: "#1c3a6b",
    },
    gk: {
      body: "#1e5a3a",
      sidePanels: { color: "#1c3a7a" },
      collar: { style: "crew", color: "#1c3a7a" },
      shoulder: { color: "#1c3a7a", width: 5 },
    },
  },
  // Crystal Palace: white with a sash of red then blue lines, the same lines over both shoulders.
  31: {
    home: {
      body: WHITE,
      patterns: [
        {
          type: "sash",
          y: 30,
          slope: -0.62,
          lines: [
            [62, 62.5, "#e03a3e"],
            [63, 63.5, "#e03a3e"],
            [64.9, 66.3, "#e03a3e"],
            [67.2, 69.6, "#e03a3e"],
            [70, 72.9, "#e03a3e"],
            [74.3, 76.6, "#1b458f"],
            [77.1, 79, "#1b458f"],
            [80.4, 81.3, "#1b458f"],
            [83.2, 83.7, "#1b458f"],
            [84.1, 84.6, "#1b458f"],
          ],
        },
      ],
      collar: { style: "crew", color: WHITE, trim: "#1b458f" },
      shoulder: [
        { color: "#1b458f", width: 0.5, offset: -1.2 },
        { color: "#1b458f", width: 0.7, offset: -0.4 },
        { color: "#1b458f", width: 0.9, offset: 0.5 },
        { color: "#e03a3e", width: 0.9, offset: 1.6 },
        { color: "#e03a3e", width: 0.8, offset: 2.6 },
        { color: "#e03a3e", width: 0.7, offset: 3.5 },
        { color: "#e03a3e", width: 0.6, offset: 4.4 },
        { color: "#e03a3e", width: 0.5, offset: 5.2 },
      ],
      cuff: WHITE,
      cuffTrim: ["#e03a3e", "#1b458f"],
    },
    gk: {
      body: "#6cdb4b",
      patterns: [{ type: "zigzag", colors: ["#52c235"], size: 8, opacity: 0.75 }],
      sidePanels: { color: "#e0468f" },
      collar: { style: "crew", color: "#58d23a" },
    },
  },
  // Everton: royal blue, white collar lined in yellow, yellow and white cuffs.
  11: {
    home: {
      body: "#1f459c",
      collar: { style: "crew", color: WHITE, inner: "#f2b51c" },
      cuff: "#f2b51c",
      cuffTrim: WHITE,
    },
    gk: {
      body: "#7bee07",
      patterns: [{ type: "speckle", color: "#b2ff5c", count: 46, length: 10, opacity: 0.6, angle: 0 }],
      collar: { style: "crew", color: BLACK },
    },
  },
  // Fulham: white, black collar edged in red, black shoulder band, black cuffs edged in red.
  54: {
    home: {
      body: WHITE,
      collar: { style: "crew", color: BLACK, trim: "#d8232a" },
      shoulder: { color: BLACK, width: 3 },
      cuff: BLACK,
      cuffTrim: "#d8232a",
    },
    gk: {
      body: "#2eaae9",
      forearms: "#1f8fd6",
      patterns: [{ type: "lower", style: "maze", colors: ["#d8f2ff", "#7fcdf5"], from: 98 }],
      shoulder: { color: "#9ad8f5", width: 3.5 },
      collar: { style: "crew", color: "#3fb6ff" },
    },
  },
  // Hull City: amber and black stripes, a black one in the centre; white polo collar and cuffs.
  88: {
    home: {
      body: "#272322",
      sleeves: "#f39a0b",
      patterns: [{ type: "stripes", colors: ["#272322", "#f39a0b"], widths: [12.2, 15] }],
      collar: { style: "polo", color: WHITE },
      cuff: WHITE,
    },
    gk: {
      body: "#0d3b2a",
      collar: { style: "crew", color: "#0d3b2a", trim: WHITE },
      cuff: "#0d3b2a",
      cuffTrim: WHITE,
    },
  },
  // Ipswich Town: blue with white side panels, blue collar ringed in white, white cuffs.
  40: {
    home: {
      body: "#123c88",
      sidePanels: { color: WHITE },
      collar: { style: "crew", color: "#123c88", trim: WHITE },
      cuff: WHITE,
    },
    gk: {
      body: "#5fd6c4",
      sleeves: "#6fe3d0",
      patterns: [{ type: "speckle", color: "#e6f9a8", count: 60, length: 22, opacity: 0.85, spread: 360, sleeves: false }],
      collar: { style: "crew", color: "#3fae9c" },
    },
  },
  // Leeds: white with thin blue and yellow lines from under the collar; blue shoulder band.
  2: {
    home: {
      body: WHITE,
      patterns: [{ type: "lines", colors: ["#2a5aa8", "#f2d33c"], gap: 7, from: 18 }],
      collar: { style: "crew", color: "#f2d33c", trim: "#1f4e9c" },
      shoulder: { color: "#1f4e9c", width: 3 },
      cuff: "#1f4e9c",
      cuffTrim: "#f2d33c",
    },
    gk: {
      body: "#6ff57a",
      patterns: [{ type: "lower", style: "maze", colors: ["#3ab54a", "#2f9e3e"], from: 95 }],
      collar: { style: "crew", color: "#5fe86a" },
      shoulder: { color: "#155c24", width: 3.5 },
    },
  },
  // Liverpool: red with a white print of thin lines and small triangles; white trims.
  14: {
    home: {
      body: "#a71435",
      patterns: [
        { type: "speckle", color: "#ffffff", count: 64, length: 8, opacity: 0.6 },
        { type: "shards", colors: ["#ffffff"], count: 30, size: 2.6, opacity: 0.65 },
      ],
      collar: { style: "crew", color: WHITE, inner: "#c66f81" },
      shoulder: { color: WHITE, width: 3 },
      cuff: WHITE,
    },
    gk: {
      body: "#1f4d3c",
      patterns: [
        { type: "speckle", color: "#ffffff", count: 64, length: 8, opacity: 0.55 },
        { type: "shards", colors: ["#ffffff"], count: 30, size: 2.6, opacity: 0.6 },
      ],
      collar: { style: "crew", color: "#1f4d3c", inner: "#d4e1de" },
      shoulder: { color: WHITE, width: 3 },
    },
  },
  // Man City: sky blue fading to white at the hem, white collar and cuffs.
  43: {
    home: {
      body: "#7eb9dc",
      fade: "#effdfd",
      collar: { style: "crew", color: WHITE },
      cuff: WHITE,
    },
    gk: {
      body: "#ff7a5c",
      fade: "#2a0c0c",
      patterns: [{ type: "hex", color: "#1a0808", size: 1.9 }],
      collar: { style: "crew", color: BLACK },
      cuff: "#22090a",
    },
  },
  // Man Utd: red, red polo collar tipped in white, white shoulder band, white and black cuffs.
  1: {
    home: {
      body: "#be0d26",
      collar: { style: "polo", color: "#b00b22", trim: WHITE },
      shoulder: { color: WHITE, width: 3 },
      cuff: WHITE,
      cuffTrim: BLACK,
    },
    gk: {
      body: "#141414",
      patterns: [{ type: "lower", style: "maze", colors: ["#303030", "#3c3c3c"], from: 92 }],
      collar: { style: "crew", color: "#1a1a1a" },
      shoulder: { color: "#9a9a9a", width: 3.5 },
    },
  },
  // Newcastle: a wide black centre stripe and barcode-like black bars on white; sky-blue shoulders.
  4: {
    home: {
      body: WHITE,
      patterns: [
        {
          type: "bars",
          color: BLACK,
          bars: [
            [0, 4.9],
            [5.6, 6.8],
            [7.8, 8.5],
            [10.3, 11],
            [17.9, 18.8],
            [20.4, 21.4],
            [22.3, 23.5],
            [24.2, 32.5],
            [35, 37.5],
            [40.5, 42.5],
            [46, 48],
          ],
          sleeves: true,
        },
      ],
      collar: { style: "crew", color: BLACK },
      shoulder: { color: "#6fb3dc", width: 3.5 },
      cuff: "#6fb3dc",
      cuffTrim: BLACK,
    },
    gk: {
      body: "#fdf20d",
      patterns: [{ type: "lower", style: "shards", colors: ["#fff8a8", "#e9cb2c", "#fffbd6"], from: 94, opacity: 0.75 }],
      collar: { style: "crew", color: "#fdf20d" },
      shoulder: { color: BLACK, width: 3.5 },
    },
  },
  // Nott'm Forest: red with a darker tonal print, white shoulder band.
  17: {
    home: {
      body: "#c4292e",
      patterns: [{ type: "mottle", color: "#8a1c24", opacity: 0.6 }],
      collar: { style: "crew", color: "#e0262c" },
      shoulder: { color: WHITE, width: 3 },
      cuff: "#e0262c",
    },
    gk: {
      body: "#36a9f5",
      forearms: "#1f86dc",
      patterns: [{ type: "lower", style: "maze", colors: ["#1c7fd6", "#6cc3fa"], from: 95 }],
      shoulder: { color: "#8fd3fb", width: 3.5 },
      collar: { style: "crew", color: "#36a9f5" },
    },
  },
  // Spurs: white, a navy panel down the wearer's left side, navy-edged cuffs.
  6: {
    home: {
      body: WHITE,
      sidePanels: { color: "#132257", side: "right" },
      collar: { style: "v", color: WHITE, inner: "#dcdcdc" },
      cuff: WHITE,
      cuffTrim: "#132257",
    },
    gk: {
      body: "#f53d86",
      patterns: [{ type: "zigzag", colors: ["#ff9cc0", "#a65cf2"], size: 7, opacity: 0.95 }],
      collar: { style: "crew", color: WHITE, inner: "#efefef" },
      seam: { color: "#1c1c3a", width: 0.8 },
    },
  },
  // Sunderland: red and white stripes, a red one in the centre; white polo collar and cuffs.
  56: {
    home: {
      body: "#d51d21",
      patterns: [{ type: "stripes", colors: ["#d51d21", WHITE], widths: [7, 7.5], sleeves: true }],
      collar: { style: "polo", color: WHITE },
      cuff: WHITE,
    },
    gk: {
      body: "#f6cc1b",
      patterns: [{ type: "mottle", color: "#d9a90f" }],
      collar: { style: "crew", color: "#f6cc1b" },
    },
  },
};

/** The kit to draw, or null for the plain shirt (no code, or a club we haven't drawn). */
export function kitFor(teamCode: number | null | undefined, isGoalkeeper: boolean): Kit | null {
  if (teamCode == null) return null;
  const club = KITS[teamCode];
  if (!club) return null;
  return isGoalkeeper ? club.gk : club.home;
}

/** Height / width of the drawn shirt (the old FPL images' shape, so layouts don't move). */
export const SHIRT_ASPECT = 145 / 110;
