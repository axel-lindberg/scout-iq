/**
 * Where club badges come from: the Premier League's own SVG badges, keyed by the team *code*
 * (Arsenal = 3), like the shirts. The badges are the clubs' trademarks: fine for a personal tool,
 * hotlinked and never committed; replace them before hosting the site publicly.
 */
const BASE = "https://resources.premierleague.com/premierleague/badges";

/**
 * e.g. badgeUrl(3, 28) -> .../badges/100/t3.png. The PNGs are all square with the crest centred,
 * so every club sits in the same box (the SVGs have wildly different proportions and sizes).
 * Sizes served: 50 and 100 px; pick one at least twice the displayed size where possible.
 */
export function badgeUrl(teamCode: number, displaySize = 28): string {
  return `${BASE}/${displaySize * 2 <= 50 ? "50" : "100"}/t${String(teamCode)}.png`;
}
