/** Pieces of the Fixtures page. */
import type { RatedFixture } from "../../api/endpoints";
import { Tooltip } from "../../components/Tooltip";
import { Segmented } from "../../components/ui/Segmented";
import { label, LEVEL_FILL, LEVEL_NAME, type Level, type Mode, type Order } from "../../lib/difficulty";
import { describeFixture, formatValue, levelFor, MODES, valueOf } from "../../lib/fixtureValues";
import type { FixturesView } from "./useFixturesView";

const LEVELS: Level[] = [1, 2, 3, 4, 5];
const ORDERS: { value: Order; label: string }[] = [
  { value: "easiest", label: "Easiest first" },
  { value: "hardest", label: "Hardest first" },
];

/** Page title + the range and source, in the Predictions page's header style. */
export function PageHead({ v, title = "Fixtures" }: { v: FixturesView; title?: string }) {
  const g = v.gameweeks;
  return (
    <header className="mb-6">
      <h1 className="text-[40px] leading-[1.05] font-semibold tracking-[-0.03em] sm:text-[48px]">{title}</h1>
      <p className="mt-2 text-[15px] text-ink-2">
        {g.length > 0 ? `GW${String(g[0])}–${String(g.at(-1))} · ` : ""}Projected goals, goal difference and clean-sheet chances per fixture, from this season&apos;s xG.
      </p>
    </header>
  );
}

export function Controls({ v, order = true, values }: { v: FixturesView; order?: boolean; values?: { on: boolean; set: (on: boolean) => void } }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Segmented
        label="Rate by"
        value={v.view.mode}
        options={MODES}
        onChange={(mode: Mode) => {
          v.setView({ mode });
        }}
      />
      {order && (
        <Segmented
          label="Sort"
          value={v.view.order}
          options={ORDERS}
          onChange={(o: Order) => {
            v.setView({ order: o });
          }}
        />
      )}
      {values && (
        <button
          type="button"
          aria-pressed={values.on}
          className="ui-press h-10 rounded-full px-4 text-[14px] font-medium text-ink-2 transition-colors duration-300 hover:text-ink aria-pressed:bg-surface-3 aria-pressed:text-ink"
          onClick={() => {
            values.set(!values.on);
          }}
        >
          Show values
        </button>
      )}
    </div>
  );
}

export function Legend({ className = "" }: { className?: string }) {
  return (
    <ul aria-label="Colour key" className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      {LEVELS.map((l) => (
        <li key={l} className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${LEVEL_FILL[l]}`}>
          {LEVEL_NAME[l]}
        </li>
      ))}
    </ul>
  );
}

/** One fixture as a coloured pill, its value on top when asked; every number on hover. */
export function FixturePill({ f, mode, cuts, showValue = false }: { f: RatedFixture; mode: Mode; cuts: readonly number[]; showValue?: boolean }) {
  const x = valueOf(f, mode);
  return (
    <Tooltip
      content={describeFixture(f)}
      className={`flex w-full flex-col items-center rounded-[10px] px-1.5 py-1.5 leading-tight whitespace-nowrap ${LEVEL_FILL[levelFor(x, cuts)]}`}
    >
      {showValue && <span className="ui-num text-[15px] font-bold tracking-[-0.01em]">{formatValue(x, mode)}</span>}
      <span className={showValue ? "text-[11px] font-medium opacity-85" : "text-[12px] font-semibold sm:text-[13px]"}>{label(f)}</span>
    </Tooltip>
  );
}

export function Blank({ className = "" }: { className?: string }) {
  return (
    <span className={`block rounded-[10px] border border-dashed border-border-btn py-1.5 text-center text-[12px] text-muted ${className}`}>
      <span aria-hidden="true">—</span>
      <span className="sr-only">Blank gameweek</span>
    </span>
  );
}

export function States({ v }: { v: FixturesView }) {
  if (v.isPending) return <p className="text-[15px] text-muted">Loading fixtures…</p>;
  if (v.error)
    return (
      <p role="alert" className="text-[15px] text-bad">
        Couldn&apos;t load the fixtures: {v.error.message}
      </p>
    );
  if (v.teams.length === 0) return <p className="text-[15px] text-muted">No fixture ratings yet. Run scripts/update.py and restart the server.</p>;
  return null;
}
