export const VARIANTS = [
  { id: "original", short: "Orig", idea: "The current page, untouched." },
  { id: "a", short: "A", idea: "Minimal dark: whitespace, one accent, big numerals." },
  { id: "b", short: "B", idea: "Analyst dashboard: dense table, heat cells, sparklines." },
  { id: "c", short: "C", idea: "Matchday cards: shirts, bold type, a fixture strip per player." },
  { id: "d", short: "D", idea: "Editorial: a newspaper data page built around the 5-GW heatmap." },
] as const;

export type VariantId = (typeof VARIANTS)[number]["id"];

export function readVariant(search: string): VariantId {
  const v = new URLSearchParams(search).get("variant")?.toLowerCase();
  return VARIANTS.find((x) => x.id === v)?.id ?? "original";
}
