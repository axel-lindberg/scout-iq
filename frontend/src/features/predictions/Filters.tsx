import { useId } from "react";
import { Segmented } from "../../components/ui/Segmented";
import { HORIZON, POSITIONS } from "./filterValues";
import type { PredictionsState } from "./usePredictionsState";

const POSITION_OPTIONS = [{ value: "", label: "All" }, ...POSITIONS.map((p): { value: string; label: string } => ({ value: p, label: p }))];
const RANK_OPTIONS = [
  { value: "next", label: "Next GW" },
  { value: "horizon", label: `Next ${HORIZON}` },
] as const;

/** Position and rank as segmented pills, then max price and team as small pill inputs. */
export function Filters({ s }: { s: PredictionsState }) {
  const id = useId();
  return (
    <div role="group" aria-label="Filters" className="flex flex-wrap items-center gap-3">
      <Segmented
        label="Position"
        value={s.filters.position}
        options={POSITION_OPTIONS}
        onChange={(position) => {
          s.setFilter({ position });
        }}
      />
      <Segmented
        label="Rank by"
        value={s.filters.rankBy}
        options={RANK_OPTIONS}
        onChange={(rankBy) => {
          s.setFilter({ rankBy });
        }}
      />
      <label htmlFor={`${id}-price`} className="sr-only">
        Max £m
      </label>
      <input
        id={`${id}-price`}
        className="ui-input ui-num w-[116px]"
        type="number"
        inputMode="decimal"
        min={3.5}
        max={16}
        step={0.5}
        placeholder="Max £m"
        value={s.filters.maxPrice}
        onChange={(e) => {
          s.setFilter({ maxPrice: e.target.value });
        }}
      />
      <label htmlFor={`${id}-team`} className="sr-only">
        Team
      </label>
      <input
        id={`${id}-team`}
        className="ui-input w-[116px]"
        type="text"
        autoComplete="off"
        placeholder="Team"
        value={s.filters.team}
        onChange={(e) => {
          s.setFilter({ team: e.target.value });
        }}
      />
      <span className="ui-caption" aria-live="polite">
        {s.updating ? "Updating…" : ""}
      </span>
    </div>
  );
}
