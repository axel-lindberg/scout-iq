/**
 * Variant A: minimal, Apple-like dark. One column of generous rows, one accent colour, and the
 * expected points as large numerals with a hairline bar; the five-gameweek outlook is a quiet
 * row of bars. Filters sit in a translucent bar that sticks while the list scrolls under it.
 */
import { useId, useRef, type RefObject } from "react";
import type { Player } from "../../../api/endpoints";
import { useStatus } from "../../../api/queries";
import { AvailabilityBadge } from "../../../components/AvailabilityBadge";
import { ChatPanel } from "../../../features/chat/ChatPanel";
import { ComparePanel } from "../../../features/compare/ComparePanel";
import { POSITIONS } from "../../../features/predictions/filterValues";
import { availability } from "../../../lib/format";
import { fixtureOf, perGw } from "../shared/data";
import { HORIZON, MAX_COMPARE, usePredictionsState, type PredictionsState } from "../shared/usePredictionsState";
import "./tokens.css";

function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-(--a-radius-sm) bg-surface-2 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          className="a-press min-h-8 rounded-[8px] px-3 text-[13px] font-medium text-muted hover:text-ink aria-pressed:bg-[#3a3a3c] aria-pressed:text-ink aria-pressed:shadow-[0_1px_3px_rgb(0_0_0/0.4)]"
          onClick={() => {
            onChange(o.value);
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Toolbar({ s }: { s: PredictionsState }) {
  const id = useId();
  const input =
    "min-h-8 rounded-(--a-radius-sm) border border-transparent bg-surface-2 px-3 text-[13px] text-ink placeholder:text-(--a-faint) hover:border-line focus:border-accent";
  return (
    <div className="a-glass sticky top-0 z-20 -mx-4 border-b border-(--a-hairline) px-4 py-3 sm:-mx-6 sm:px-6">
      <div className="flex items-center gap-3 overflow-x-auto sm:flex-wrap sm:overflow-visible [&>*]:shrink-0" role="group" aria-label="Filters">
        <Segmented
          label="Position"
          value={s.filters.position}
          options={[{ value: "", label: "All" }, ...POSITIONS.map((p): { value: string; label: string } => ({ value: p, label: p }))]}
          onChange={(position) => {
            s.setFilter({ position });
          }}
        />
        <Segmented
          label="Rank by"
          value={s.filters.rankBy}
          options={[
            { value: "next", label: "Next GW" },
            { value: "horizon", label: `Next ${HORIZON}` },
          ]}
          onChange={(rankBy) => {
            s.setFilter({ rankBy });
          }}
        />
        <label htmlFor={`${id}-price`} className="sr-only">
          Max £m
        </label>
        <input
          id={`${id}-price`}
          className={`${input} w-24 tabular-nums`}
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
          className={`${input} w-28`}
          type="text"
          autoComplete="off"
          placeholder="Team"
          value={s.filters.team}
          onChange={(e) => {
            s.setFilter({ team: e.target.value });
          }}
        />
        <p className="ml-auto text-xs text-muted" aria-live="polite">
          {s.updating ? "Updating…" : ""}
        </p>
      </div>
    </div>
  );
}

function Outlook({ p, gameweeks, max }: { p: Player; gameweeks: readonly number[]; max: number }) {
  const xs = perGw(p, gameweeks);
  return (
    <div className="flex items-end gap-1" aria-hidden="true">
      {xs.map((x, i) => (
        <span key={gameweeks[i]} className="flex w-7 flex-col items-center gap-1" title={`GW${gameweeks[i]} ${fixtureOf(p, gameweeks[i] ?? 0, i) || "blank"}: ${x.toFixed(1)}`}>
          <span className="flex h-7 w-1.5 items-end overflow-hidden rounded-full bg-(--a-hairline)">
            <span
              className="block w-full rounded-full"
              style={{
                height: `${Math.round((100 * x) / max)}%`,
                background: i === 0 ? "var(--accent)" : "var(--ink)",
                opacity: i === 0 ? 1 : 0.55 - i * 0.06,
              }}
            />
          </span>
          <span className="text-[10px] tracking-[0.02em] text-(--a-faint) tabular-nums">{x.toFixed(1)}</span>
        </span>
      ))}
    </div>
  );
}

function Row({ p, rank, s, max, hmax }: { p: Player; rank: number; s: PredictionsState; max: number; hmax: number }) {
  const horizon = s.filters.rankBy === "horizon" && p.expected_points_horizon_adjusted != null;
  const big = horizon ? (p.expected_points_horizon_adjusted ?? 0) : p.expected_points_adjusted;
  const share = big / (horizon ? hmax : max);
  const checked = s.isSelected(p.full_name);
  const fit = availability(p) === "fit";
  return (
    <li
      data-selected={checked}
      className="grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 border-b border-(--a-hairline) py-5 last:border-0 sm:grid-cols-[28px_28px_minmax(0,1fr)_auto_120px]"
    >
      <input
        type="checkbox"
        className="a-check"
        aria-label={`Select ${p.name} to compare`}
        checked={checked}
        disabled={!checked && s.selectionFull}
        onChange={(e) => {
          s.toggle(p.full_name, e.target.checked);
        }}
      />
      <span className="hidden text-right text-[13px] text-(--a-faint) tabular-nums sm:block">{rank}</span>
      <div className="min-w-0">
        <p className="truncate text-[17px] font-semibold tracking-[-0.01em]">{p.name}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] text-muted">
          <span>{p.team}</span>
          <span aria-hidden="true">·</span>
          <span>{p.position}</span>
          <span aria-hidden="true">·</span>
          <span>{p.fixtures || "No fixture"}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">£{p.price.toFixed(1)}m</span>
          {!fit && <AvailabilityBadge player={p} />}
        </p>
      </div>
      <div className="col-span-2 col-start-2 row-start-2 sm:col-span-1 sm:col-start-auto sm:row-start-auto">
        <Outlook p={p} gameweeks={s.gameweeks} max={max} />
      </div>
      <div className="text-right">
        <p className="text-[30px] leading-none font-semibold tracking-[-0.03em] tabular-nums" style={{ fontFamily: "var(--a-font-display)" }}>
          {big.toFixed(1)}
        </p>
        <p className="mt-1 text-[11px] tracking-[0.02em] text-muted">
          {horizon ? `${HORIZON} GWs · next ${p.expected_points_adjusted.toFixed(1)}` : "xPts"}
        </p>
        <span className="mt-2 ml-auto block h-0.5 w-full max-w-[120px] overflow-hidden rounded-full bg-(--a-hairline)" aria-hidden="true">
          <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.round(100 * share)}%` }} />
        </span>
      </div>
    </li>
  );
}

function Stats() {
  const { data } = useStatus();
  const card = data?.model_card;
  const mae = card?.mae?.LightGBM;
  const base = card?.mae?.["season average to date"];
  const cap = card?.captain_points_per_gw?.LightGBM;
  if (mae === undefined) return null;
  const items: [string, string][] = [[mae.toFixed(2), "points typical error"]];
  if (base) items.push([`${(((base - mae) / base) * 100).toFixed(0)}%`, "better than the season average"]);
  if (cap !== undefined) items.push([cap.toFixed(1), "captain points per gameweek"]);
  return (
    <dl aria-label="Model evaluation" className="mt-8 grid grid-cols-3 gap-x-6 sm:flex sm:gap-x-12">
      {items.map(([v, l]) => (
        <div key={l}>
          <dt className="sr-only">{l}</dt>
          <dd className="text-[22px] sm:text-[28px] leading-none font-semibold tracking-[-0.02em] tabular-nums">{v}</dd>
          <dd className="mt-1.5 text-[13px] text-muted">{l}</dd>
        </div>
      ))}
    </dl>
  );
}

function Dock({ s, buttonRef }: { s: PredictionsState; buttonRef: RefObject<HTMLButtonElement | null> }) {
  if (s.selected.length === 0) return null;
  return (
    <div className="a-glass a-dock fixed bottom-5 left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 rounded-full border border-(--a-hairline) py-2 pr-2 pl-5 shadow-[0_12px_40px_rgb(0_0_0/0.5)]">
      <p className="max-w-[40vw] truncate text-[13px] text-ink">
        {s.selected.length} of {MAX_COMPARE} selected
      </p>
      <button type="button" className="a-press text-[13px] text-muted hover:text-ink" onClick={s.clearSelection}>
        Clear
      </button>
      <button
        ref={buttonRef}
        type="button"
        disabled={!s.canCompare}
        className="a-press min-h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-bg disabled:opacity-40"
        onClick={s.openCompare}
      >
        Compare
      </button>
    </div>
  );
}

export function VariantA() {
  const s = usePredictionsState();
  const compareButton = useRef<HTMLButtonElement>(null);
  const { data: status } = useStatus();
  const max = Math.max(1, ...s.players.map((p) => p.expected_points_adjusted));
  const hmax = Math.max(1, ...s.players.map((p) => p.expected_points_horizon_adjusted ?? 0));
  return (
    <div className="grid items-start gap-x-12 xl:grid-cols-[minmax(0,1fr)_360px]">
      <section aria-labelledby="a-title" className="min-w-0">
        <header className="pt-(--a-section) pb-10">
          <p className="text-[13px] font-medium tracking-[0.01em] text-accent">
            {status ? `Gameweek ${status.gameweek} · ${status.season}` : " "}
          </p>
          <h2 id="a-title" className="mt-2 text-[clamp(2.5rem,6vw,4.25rem)] leading-[1.02] font-semibold tracking-[-0.035em]" style={{ fontFamily: "var(--a-font-display)" }}>
            Expected points.
          </h2>
          <p className="mt-3 max-w-[46ch] text-[17px] leading-[1.45] text-muted">
            The model's top 30 {s.filters.rankBy === "horizon" ? `over the next ${HORIZON} gameweeks` : "for the next gameweek"}, adjusted for each player's chance of playing.
          </p>
          <Stats />
        </header>

        <Toolbar s={s} />
        <p className="sr-only" aria-live="polite">
          {s.selectionFull ? `${MAX_COMPARE} players selected, the most you can compare.` : ""}
        </p>

        {s.comparing && (
          <div className="mt-6 rounded-(--a-radius-lg) bg-surface p-5">
            <ComparePanel
              names={s.comparing}
              onClose={() => {
                s.closeCompare();
                compareButton.current?.focus();
              }}
            />
          </div>
        )}

        <div className={s.isPlaceholderData ? "opacity-50 transition-opacity" : "transition-opacity"}>
          {s.isPending ? (
            <p className="py-16 text-center text-muted">Loading predictions…</p>
          ) : s.error ? (
            <p role="alert" className="py-16 text-center text-bad">
              Couldn't load predictions: {s.error.message}{" "}
              <button type="button" className="a-press ml-2 underline" onClick={() => void s.refetch()}>
                Retry
              </button>
            </p>
          ) : s.players.length === 0 ? (
            <p className="py-16 text-center text-muted">No players match these filters.</p>
          ) : (
            <>
            <div aria-hidden="true" className="mt-6 hidden grid-cols-[28px_28px_minmax(0,1fr)_auto_120px] gap-x-4 text-[11px] font-medium tracking-[0.04em] text-(--a-faint) uppercase sm:grid">
              <span />
              <span />
              <span>Player</span>
              <span className="flex gap-1">
                {s.gameweeks.map((gw) => (
                  <span key={gw} className="w-7 text-center">
                    {gw}
                  </span>
                ))}
              </span>
              <span className="text-right">{s.filters.rankBy === "horizon" ? `${HORIZON} GWs` : `GW ${s.gameweeks[0] ?? ""}`}</span>
            </div>
            <ol aria-label="Players ranked by expected points">
              {s.players.map((p, i) => (
                <Row key={`${p.full_name}-${p.team}`} p={p} rank={i + 1} s={s} max={max} hmax={hmax} />
              ))}
            </ol>
            </>
          )}
        </div>
        <p className="mt-8 mb-24 max-w-[70ch] text-[13px] leading-[1.6] text-muted">
          Typical error is about 1.9 points per player per match, so treat small differences as ties. Bars to the right of each
          player show the next {HORIZON} gameweeks; later ones are fainter because they're less certain. A double gameweek adds
          both fixtures; a blank is 0.
        </p>
      </section>
      <aside aria-label="Ask the scout" className="pb-24 xl:sticky xl:top-6 xl:pt-(--a-section)">
        <div className="overflow-hidden rounded-(--a-radius-lg) [&>section]:border-0 [&>section]:bg-surface">
          <ChatPanel />
        </div>
      </aside>
      <Dock s={s} buttonRef={compareButton} />
    </div>
  );
}
