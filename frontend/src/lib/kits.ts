/**
 * Our own drawn club kits: colours, stripes, collars and trims that echo each club's current shirts,
 * drawn by `components/Shirt.tsx`. No crests, sponsors or kit-maker marks (those are trademarks), so a
 * maker's three shoulder stripes become one plain band. Keyed by FPL team *code* (Arsenal = 3), not
 * the team id; a code that isn't here gets the plain grey shirt. Add a club here when it's promoted.
 */

export type Pattern =
  /** Vertical stripes alternating `colors`, the first one centred; `centerWidth` widens that one. */
  | { type: "stripes"; colors: [string, string]; width: number; centerWidth?: number; sleeves?: boolean }
  /** Thin vertical lines every `gap` units. */
  | { type: "pinstripes"; color: string; gap: number; width?: number; sleeves?: boolean }
  /** Thin horizontal lines cycling through `colors`. */
  | { type: "lines"; colors: string[]; gap: number; from?: number }
  /** A diagonal band of thin parallel lines from the wearer's left shoulder to the right hip. */
  | { type: "sash"; colors: string[] }
  /** Rows of zigzags. */
  | { type: "zigzag"; color: string; opacity?: number }
  /** A honeycomb of hexagon outlines. */
  | { type: "hex"; color: string }
  /** Scattered triangles (a seeded layout, the same every render). */
  | { type: "shards"; colors: string[]; count?: number }
  /** Scattered short dashes. */
  | { type: "speckle"; color: string; count?: number; length?: number; opacity?: number }
  /** Soft darker clouds (a tonal print). */
  | { type: "mottle"; color: string };

export interface Collar {
  style: "crew" | "v" | "polo";
  color: string;
  /** A second, inner ring (crew and v) or the flap edges (polo). */
  trim?: string;
  /** The inside of the back of the neck; defaults to a darker body colour. */
  inner?: string;
}

export interface Kit {
  body: string;
  /** Sleeve colour; defaults to `body`. */
  sleeves?: string;
  /** Body colour at the hem: a top-to-bottom fade. */
  fade?: string;
  patterns?: Pattern[];
  collar: Collar;
  cuff?: string;
  /** A thin line along the cuff band's inner edge. */
  cuffTrim?: string;
  /** A band over the shoulders and down the top of the sleeve. */
  shoulder?: { color: string; width?: number };
  sidePanels?: { color: string; side?: "both" | "right" };
  /** A thin line from each shoulder down the side. */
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
  // Arsenal
  3: {
    home: {
      body: "#dc1a27",
      sleeves: WHITE,
      collar: { style: "crew", color: "#9b2335" },
      shoulder: { color: "#9b2335", width: 3 },
      cuff: "#c8102e",
    },
    gk: {
      body: "#e2e0dc",
      fade: "#b5b2a8",
      patterns: [{ type: "speckle", color: "#8f8c84", count: 26, opacity: 0.5 }],
      collar: { style: "crew", color: "#d0cec9" },
      shoulder: { color: BLACK, width: 3.5 },
      cuff: "#d0cec9",
    },
  },
  // Aston Villa
  7: {
    home: {
      body: "#4a1a2c",
      collar: { style: "polo", color: "#c9d6f0" },
      shoulder: { color: "#c9d6f0", width: 3 },
      cuff: "#a9c6ec",
    },
    gk: {
      body: "#fdf20d",
      fade: "#ecd73c",
      collar: { style: "crew", color: "#fdf20d" },
      shoulder: { color: BLACK, width: 3.5 },
      cuff: "#f2dc38",
    },
  },
  // Bournemouth
  91: {
    home: {
      body: "#d4252f",
      patterns: [{ type: "stripes", colors: ["#d4252f", "#2a2024"], width: 7, sleeves: true }],
      collar: { style: "crew", color: "#2a2024" },
      shoulder: { color: "#b49a62", width: 1.6 },
      cuff: "#2a2024",
      cuffTrim: "#b49a62",
    },
    gk: {
      body: "#6a5fae",
      patterns: [{ type: "shards", colors: ["#2ca5b0", "#2a2f5e", "#9d8fe0", "#38c2c4"], count: 34 }],
      collar: { style: "crew", color: "#5a4f9e" },
      cuff: "#2a2f5e",
    },
  },
  // Brentford
  94: {
    home: {
      body: WHITE,
      sleeves: "#cd0c29",
      patterns: [{ type: "stripes", colors: [WHITE, "#cd0c29"], width: 9.5 }],
      collar: { style: "crew", color: BLACK, trim: "#e0a419" },
      cuff: BLACK,
      cuffTrim: "#e0a419",
    },
    gk: {
      body: "#ecb1f5",
      fade: "#d9a0e8",
      collar: { style: "crew", color: BLACK },
      cuff: "#e2a6ee",
    },
  },
  // Brighton
  36: {
    home: {
      body: "#1b63ba",
      patterns: [{ type: "pinstripes", color: "#e8eef8", gap: 6.5, width: 0.9, sleeves: true }],
      collar: { style: "v", color: WHITE },
      cuff: "#1b63ba",
    },
    gk: {
      body: "#fb6595",
      fade: "#e23e89",
      patterns: [{ type: "zigzag", color: "#ffb0c8", opacity: 0.75 }],
      collar: { style: "crew", color: WHITE },
      cuff: WHITE,
    },
  },
  // Chelsea
  8: {
    home: {
      body: "#1e419c",
      collar: { style: "polo", color: "#1b3a8c", trim: "#e5c43a" },
      piping: "#e5c43a",
      cuff: "#1b3a8c",
    },
    gk: {
      body: "#1d2226",
      patterns: [{ type: "zigzag", color: "#4a5056", opacity: 0.9 }],
      collar: { style: "crew", color: "#2b2e31" },
      cuff: BLACK,
    },
  },
  // Coventry City
  9: {
    home: {
      body: WHITE,
      patterns: [{ type: "stripes", colors: [WHITE, "#3b7fc4"], width: 8, sleeves: true }],
      collar: { style: "v", color: "#1c3a6b" },
      cuff: WHITE,
      cuffTrim: "#1c3a6b",
    },
    gk: {
      body: "#144e2f",
      collar: { style: "crew", color: "#0f4429" },
      shoulder: { color: "#0c3a22", width: 3 },
      cuff: "#0f4429",
    },
  },
  // Crystal Palace
  31: {
    home: {
      body: WHITE,
      patterns: [{ type: "sash", colors: ["#e03a3e", "#e03a3e", "#1b458f", "#1b458f", "#e03a3e", "#1b458f"] }],
      collar: { style: "crew", color: WHITE, trim: "#1b458f" },
      cuff: WHITE,
      cuffTrim: "#e03a3e",
    },
    gk: {
      body: "#6cdb4b",
      fade: "#5bc73b",
      patterns: [{ type: "zigzag", color: "#4fb833", opacity: 0.6 }],
      sidePanels: { color: "#d9468e" },
      collar: { style: "crew", color: "#4de233" },
      cuff: "#5bc73b",
    },
  },
  // Everton
  11: {
    home: {
      body: "#1f459c",
      collar: { style: "crew", color: "#f2b51c", trim: WHITE },
      cuff: "#f2b51c",
      cuffTrim: WHITE,
    },
    gk: {
      body: "#7bee07",
      fade: "#65d300",
      collar: { style: "crew", color: BLACK },
      cuff: "#72e004",
    },
  },
  // Fulham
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
      fade: "#9fd8f5",
      shoulder: { color: "#6cc8f5", width: 3 },
      collar: { style: "crew", color: "#3fb6ff" },
      cuff: "#2a9fe0",
    },
  },
  // Hull City
  88: {
    home: {
      body: "#272322",
      sleeves: "#f39a0b",
      patterns: [{ type: "stripes", colors: ["#272322", "#f39a0b"], width: 10, centerWidth: 12 }],
      collar: { style: "polo", color: WHITE },
      cuff: WHITE,
    },
    gk: {
      body: "#073324",
      collar: { style: "crew", color: "#073324", trim: WHITE },
      cuff: "#073324",
      cuffTrim: WHITE,
    },
  },
  // Ipswich Town
  40: {
    home: {
      body: "#123c88",
      sidePanels: { color: WHITE },
      collar: { style: "crew", color: "#123c88", trim: WHITE },
      cuff: WHITE,
    },
    gk: {
      body: "#73d5c1",
      fade: "#449f95",
      patterns: [{ type: "speckle", color: "#e3fff4", count: 30, length: 12, opacity: 0.7 }],
      collar: { style: "crew", color: "#378a7f" },
      cuff: "#5ab6ae",
    },
  },
  // Leeds
  2: {
    home: {
      body: WHITE,
      patterns: [{ type: "lines", colors: ["#f2d33c", "#2a5aa8"], gap: 6, from: 30 }],
      collar: { style: "crew", color: "#f2d33c", trim: "#1f4e9c" },
      shoulder: { color: "#1f4e9c", width: 3 },
      cuff: "#f2d33c",
      cuffTrim: "#1f4e9c",
    },
    gk: {
      body: "#7efd85",
      fade: "#4dc04f",
      collar: { style: "crew", color: "#52ee5c" },
      shoulder: { color: "#1f6e2c", width: 3.5 },
      cuff: "#5fdc66",
    },
  },
  // Liverpool
  14: {
    home: {
      body: "#a71435",
      patterns: [{ type: "speckle", color: "#ffffff", count: 44, opacity: 0.55 }],
      collar: { style: "crew", color: WHITE, inner: "#c66f81" },
      shoulder: { color: WHITE, width: 3 },
      cuff: WHITE,
    },
    gk: {
      body: "#235945",
      fade: "#1a302b",
      patterns: [{ type: "speckle", color: "#ffffff", count: 44, opacity: 0.45 }],
      collar: { style: "crew", color: "#d4e1de" },
      shoulder: { color: WHITE, width: 3 },
      cuff: "#1d342e",
    },
  },
  // Man City
  43: {
    home: {
      body: "#7eb9dc",
      fade: "#effdfd",
      collar: { style: "crew", color: WHITE, trim: "#6d9fc4" },
      cuff: WHITE,
    },
    gk: {
      body: "#f76a63",
      fade: "#3a1010",
      patterns: [{ type: "hex", color: "#1e0a0a" }],
      collar: { style: "crew", color: BLACK },
      cuff: "#22090a",
    },
  },
  // Man Utd
  1: {
    home: {
      body: "#be0d26",
      collar: { style: "polo", color: "#b00b22", trim: WHITE },
      shoulder: { color: WHITE, width: 3 },
      cuff: WHITE,
      cuffTrim: BLACK,
    },
    gk: {
      body: "#161616",
      collar: { style: "crew", color: "#232323" },
      shoulder: { color: "#3a3a3a", width: 3.5 },
      cuff: "#0e0e0e",
    },
  },
  // Newcastle
  4: {
    home: {
      body: BLACK,
      sleeves: WHITE,
      patterns: [{ type: "stripes", colors: [BLACK, WHITE], width: 4.5, centerWidth: 11, sleeves: true }],
      collar: { style: "crew", color: BLACK },
      shoulder: { color: "#6fb3dc", width: 3.5 },
      cuff: "#6fb3dc",
    },
    gk: {
      body: "#fdf20d",
      fade: "#ecd339",
      collar: { style: "crew", color: "#fdf20d" },
      shoulder: { color: BLACK, width: 3.5 },
      cuff: "#f4da3b",
    },
  },
  // Nott'm Forest
  17: {
    home: {
      body: "#c4292e",
      patterns: [{ type: "mottle", color: "#8a1c24" }],
      collar: { style: "crew", color: "#e0262c", trim: WHITE },
      shoulder: { color: WHITE, width: 3 },
      cuff: "#e0262c",
    },
    gk: {
      body: "#3eafff",
      fade: "#398bd8",
      patterns: [{ type: "speckle", color: "#9ad6ff", count: 24, length: 9, opacity: 0.5 }],
      collar: { style: "crew", color: "#3aa9fb" },
      cuff: "#37a0f0",
    },
  },
  // Spurs
  6: {
    home: {
      body: WHITE,
      sidePanels: { color: "#132257", side: "right" },
      collar: { style: "v", color: WHITE, inner: "#dcdcdc" },
      cuff: WHITE,
      cuffTrim: "#132257",
    },
    gk: {
      body: "#f9608f",
      fade: "#e03c88",
      patterns: [{ type: "zigzag", color: "#ffa3c0", opacity: 0.7 }],
      collar: { style: "crew", color: WHITE },
      cuff: WHITE,
    },
  },
  // Sunderland
  56: {
    home: {
      body: "#d51d21",
      patterns: [{ type: "stripes", colors: ["#d51d21", WHITE], width: 6.5, sleeves: true }],
      collar: { style: "polo", color: WHITE, trim: BLACK },
      cuff: WHITE,
    },
    gk: {
      body: "#fdd618",
      fade: "#ecc115",
      collar: { style: "crew", color: BLACK, trim: "#fdd618" },
      shoulder: { color: "#1f1f1f", width: 2 },
      cuff: "#f6c915",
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
