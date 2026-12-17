export const VARIANTS = [
  { id: "original", short: "Orig", idea: "The current page, untouched." },
  { id: "a", short: "A", idea: "Ranked table: big title, model tiles, one calm table." },
  { id: "b", short: "B", idea: "Spotlight and cards: the top pick large, everyone else as cards." },
  { id: "c", short: "C", idea: "List and detail: a ranked list, the chosen player in a large card." },
] as const;

export type VariantId = (typeof VARIANTS)[number]["id"];

export function readVariant(search: string): VariantId {
  const v = new URLSearchParams(search).get("variant")?.toLowerCase();
  return VARIANTS.find((x) => x.id === v)?.id ?? "original";
}
