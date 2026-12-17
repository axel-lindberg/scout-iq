export const VARIANTS = [
  { id: "original", short: "Orig", idea: "The current page, untouched." },
] as const;

export type VariantId = (typeof VARIANTS)[number]["id"];

export function readVariant(search: string): VariantId {
  const v = new URLSearchParams(search).get("variant")?.toLowerCase();
  return VARIANTS.find((x) => x.id === v)?.id ?? "original";
}
