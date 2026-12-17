/**
 * Everything the Predictions page knows, without any markup: the same filters, debounce, query,
 * compare selection and limits as `features/predictions/PredictionsPanel`, so every design variant
 * shows exactly the same data and behaves the same way. Presentation lives in the variants.
 */
import { useState } from "react";
import { usePredictions } from "../../../api/queries";
import { HORIZON, toQuery, type FilterValues } from "../../../features/predictions/filterValues";
import { useDebouncedValue } from "../../../lib/useDebouncedValue";

export const MAX_COMPARE = 4;
const DEBOUNCE_MS = 300;
export { HORIZON };

/** `topN`: how many players to ask for (the original page asks for 30; at most 30). */
export function usePredictionsState({ topN = 30 }: { topN?: number } = {}) {
  const [filters, setFilters] = useState<FilterValues>({ position: "", maxPrice: "", team: "", rankBy: "next" });
  const debouncedPrice = useDebouncedValue(filters.maxPrice, DEBOUNCE_MS);
  const debouncedTeam = useDebouncedValue(filters.team, DEBOUNCE_MS);
  const query = { ...toQuery({ ...filters, maxPrice: debouncedPrice, team: debouncedTeam }), top_n: topN };
  const result = usePredictions(query);

  const [selected, setSelected] = useState<string[]>([]);
  const [comparing, setComparing] = useState<string[] | null>(null);

  const toggle = (fullName: string, checked: boolean) => {
    setSelected((s) =>
      checked ? (s.length < MAX_COMPARE && !s.includes(fullName) ? [...s, fullName] : s) : s.filter((n) => n !== fullName),
    );
  };

  return {
    filters,
    setFilter: (patch: Partial<FilterValues>) => {
      setFilters((f) => ({ ...f, ...patch }));
    },
    ...result,
    players: result.data?.players ?? [],
    /** Every gameweek in the response, next one first (just the next one if the API sent no horizon). */
    gameweeks: result.data?.gameweeks ?? (result.data ? [result.data.gameweek] : []),
    updating: result.isFetching && !result.isPending,
    selected,
    selectionFull: selected.length >= MAX_COMPARE,
    isSelected: (fullName: string) => selected.includes(fullName),
    toggle,
    clearSelection: () => {
      setSelected([]);
    },
    comparing,
    canCompare: selected.length >= 2,
    openCompare: () => {
      setComparing([...selected]);
    },
    /** Close the compare panel; the variant moves focus back to its own compare button. */
    closeCompare: () => {
      setComparing(null);
    },
  };
}

export type PredictionsState = ReturnType<typeof usePredictionsState>;
