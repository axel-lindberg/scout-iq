/**
 * Variant C, "list and detail": a ranked list on the left; the chosen player opens in a large card
 * on the right (inline under the row on phones) with the expected points front and centre, the
 * news, and each of the next five gameweeks as a row with its fixture and a bar.
 */
import { useId, useRef, useState } from "react";
import type { Player } from "../../../api/endpoints";
import { useComparison } from "../../../api/queries";
import { AvailabilityBadge } from "../../../components/AvailabilityBadge";
import { Shirt } from "../../../components/Shirt";
import { ComparePanel } from "../../../features/compare/ComparePanel";
import { availability } from "../../../lib/format";
import { NOTE, perGw, useDifficulty, useModelStats, useTeamCodes, type Difficulty } from "../shared/data";
import { isApproximate, usePlayerSearch } from "../shared/search";
import { Chat, CompareCheck, FilterBar, FixtureTags, PlayerTags, SectionHead, Status, Tag } from "../shared/ui";
import { HORIZON, MAX_COMPARE, usePredictionsState, type PredictionsState } from "../shared/usePredictionsState";
import "./layout.css";

/** A shorter list than the original's 30: anyone else is one search away. */
const TOP_N = 20;

type TeamCode = (team: string) => number | null;

/** A search hit that isn't fit only knows "doubtful"/"out": fetch its exact chance and news. */
function useExact(p: Player): Player {
  const approx = isApproximate(p);
  const { data } = useComparison(approx ? [p.full_name] : null);
  const exact = data?.players.find((x) => x.full_name === p.full_name);
  return exact ? { ...p, chance_of_playing: exact.chance_of_playing, status: exact.status, news: exact.news } : p;
}

function Detail({ p: shown, rank, s, difficulty, teamCode }: { p: Player; rank: number; s: PredictionsState; difficulty: Difficulty; teamCode: TeamCode }) {
  const p = useExact(shown);
  const xs = perGw(p, s.gameweeks);
  const max = Math.max(1, ...xs);
  const selected = s.isSelected(p.full_name);
  return (
    <article aria-label={`${p.name} details`} className="ui-card p-6 sm:p-8">
      <div className="flex items-center gap-5">
        <span className="grid size-[104px] shrink-0 place-items-center rounded-(--radius-media) bg-(--surface-2)">
          <Shirt teamCode={teamCode(p.team)} isGoalkeeper={p.position === "GK"} size={72} />
        </span>
        <div className="min-w-0">
          <p className="ui-caption text-(--accent-color)">
            #{rank} · GW{s.gameweeks[0] ?? ""}
          </p>
          <h3 className="mt-1 truncate text-[34px] leading-[1.08] font-bold tracking-[-0.03em]">{p.name}</h3>
          <p className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <PlayerTags p={p} />
            <Tag>£{p.price.toFixed(1)}m</Tag>
            <AvailabilityBadge player={p} tooltip={false} />
          </p>
        </div>
      </div>
      {p.news && availability(p) !== "fit" && <p className="mt-3 text-[14px] leading-[1.5] text-(--text-2)">{p.news}</p>}

      <div className="mt-8 flex items-end justify-between gap-6">
        <p>
          <span className="ui-xpts block text-(length:--c-detail-xpts) text-(--accent-color)">{p.expected_points_adjusted.toFixed(1)}</span>
          <span className="ui-caption mt-2 block">Expected points, next GW</span>
        </p>
        {p.expected_points_horizon_adjusted != null && (
          <p className="text-right">
            <span className="ui-num block text-[32px] leading-none font-semibold tracking-[-0.02em] text-(--text-2)">
              {p.expected_points_horizon_adjusted.toFixed(1)}
            </span>
            <span className="ui-caption mt-2 block">Next {HORIZON} GWs</span>
          </p>
        )}
      </div>

      <ol aria-label={`Next ${s.gameweeks.length} gameweeks`} className="mt-8 border-t border-(--divider)">
        {s.gameweeks.map((gw, i) => (
          <li key={gw} className="grid grid-cols-[52px_92px_minmax(40px,1fr)_40px] items-center gap-3 border-b border-(--divider) py-3.5">
            <span className="ui-caption">GW{gw}</span>
            <FixtureTags tags={difficulty(p, gw, i)} />
            <span className="h-1.5 overflow-hidden rounded-full bg-(--surface-2)" aria-hidden="true">
              <span className="block h-full rounded-full" style={{ width: `${(100 * (xs[i] ?? 0)) / max}%`, background: i === 0 ? "var(--accent-color)" : "var(--text-3)" }} />
            </span>
            <span className="ui-num text-right text-[17px] font-semibold">{(xs[i] ?? 0).toFixed(1)}</span>
          </li>
        ))}
      </ol>

      <div className="mt-8 flex flex-wrap gap-3">
        <button
          type="button"
          className="ui-btn-2 aria-pressed:border-(--accent-color) aria-pressed:text-(--accent-color)"
          aria-pressed={selected}
          disabled={!selected && s.selectionFull}
          onClick={() => {
            s.toggle(p.full_name, !selected);
          }}
        >
          {selected ? "✓ Added to compare" : "Add to compare"}
        </button>
      </div>
    </article>
  );
}

/** `active`: shown in the side card (wide screens); `open`: detail expanded under the row (phones). */
function Row({ p, rank, s, active, open, onShow, difficulty, teamCode }: { p: Player; rank: number; s: PredictionsState; active: boolean; open: boolean; onShow: () => void; difficulty: Difficulty; teamCode: TeamCode }) {
  const horizon = s.filters.rankBy === "horizon" && p.expected_points_horizon_adjusted != null;
  const value = horizon ? (p.expected_points_horizon_adjusted ?? 0) : p.expected_points_adjusted;
  return (
    <div
      data-active={active}
      data-open={open}
      className="ui-press flex items-center gap-3 rounded-(--radius-media) px-3 transition-colors duration-300 hover:bg-(--surface-hover) data-[open=true]:bg-(--accent-color-soft) lg:data-[active=true]:bg-(--accent-color-soft)"
    >
      <CompareCheck p={p} s={s} />
      <button type="button" aria-pressed={active} aria-expanded={open} onClick={onShow} className="flex min-w-0 flex-1 items-center gap-4 py-4 text-left">
        <span className={`ui-num w-6 text-right text-[14px] ${active ? "text-(--text-3) lg:text-(--accent-color)" : "text-(--text-3)"}`}>{rank}</span>
        <Shirt teamCode={teamCode(p.team)} isGoalkeeper={p.position === "GK"} size={34} className="shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-semibold tracking-[-0.01em]">{p.name}</span>
          <span className="mt-1.5 flex flex-wrap gap-1">
            <PlayerTags p={p} />
            <FixtureTags tags={difficulty(p, s.gameweeks[0] ?? 0, 0)} />
          </span>
        </span>
        {availability(p) !== "fit" && (
          <span className={`ui-num text-[13px] ${availability(p) === "out" ? "text-bad" : "text-warn"}`}>
            {isApproximate(p) ? p.status : `${p.chance_of_playing}%`}
          </span>
        )}
        <span className="text-right">
          <span className="ui-xpts block text-(length:--c-row-xpts)">{value.toFixed(1)}</span>
          <span className="ui-caption">{horizon ? `${HORIZON} GWs` : "xPts"}</span>
        </span>
      </button>
    </div>
  );
}

function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div className="relative w-full sm:w-[300px]">
      <label htmlFor={id} className="sr-only">
        Search players
      </label>
      <svg aria-hidden="true" viewBox="0 0 20 20" className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-(--text-3)">
        <circle cx="8.5" cy="8.5" r="5.75" fill="none" stroke="currentColor" strokeWidth="1.75" />
        <path d="M13 13l4 4" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
      </svg>
      <input
        id={id}
        type="search"
        autoComplete="off"
        spellCheck={false}
        placeholder="Search players"
        className="ui-input w-full pl-10"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
        }}
      />
    </div>
  );
}

function ModelTile() {
  const m = useModelStats();
  if (!m) return null;
  return (
    <dl aria-label="Model evaluation" className="ui-tile grid grid-cols-3 gap-4 p-6">
      {(
        [
          [m.mae.toFixed(2), "Avg error"],
          [m.improvement !== null ? `${(m.improvement * 100).toFixed(1)}%` : "–", "vs average"],
          [m.captain !== null ? m.captain.toFixed(1) : "–", "Captain pts"],
        ] as const
      ).map(([v, l]) => (
        <div key={l} className="flex flex-col-reverse gap-1">
          <dt className="ui-caption">{l}</dt>
          <dd className="ui-num text-[22px] font-semibold tracking-[-0.02em]">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function VariantC() {
  const s = usePredictionsState({ topN: TOP_N });
  const difficulty = useDifficulty();
  const teamCode = useTeamCodes();
  const compareButton = useRef<HTMLButtonElement>(null);
  // The player shown in detail: the first one until another is picked. On phones the detail opens
  // under the row only once a row is tapped (tap again to close).
  const [activeName, setActiveName] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const search = usePlayerSearch(query, s.filters, TOP_N);
  // A search lists every matching player (not just the top 30); otherwise the predictions as before.
  const players = search.hits ? search.hits.players : s.players;
  const activeIndex = Math.max(0, players.findIndex((p) => p.full_name === activeName));
  const active = players[activeIndex];
  const m = useModelStats();
  const count = search.hits
    ? `${search.hits.total} ${search.hits.total === 1 ? "match" : "matches"}${search.hits.total > search.hits.players.length ? `, top ${search.hits.players.length} shown` : ""}`
    : m
      ? `Gameweek ${m.gameweek} · ${s.players.length} players`
      : undefined;

  const list = (
    <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_var(--c-detail-width)]">
      <ol aria-labelledby="c-title" className="-mx-3 flex flex-col">
        {players.map((p, i) => (
          <li key={`${p.full_name}-${p.team}`} className="border-b border-(--divider) py-1 last:border-0">
            <Row
              p={p}
              rank={i + 1}
              s={s}
              active={i === activeIndex}
              open={p.full_name === activeName}
              difficulty={difficulty}
              teamCode={teamCode}
              onShow={() => {
                setActiveName(activeName === p.full_name ? null : p.full_name);
              }}
            />
            {p.full_name === activeName && (
              <div className="px-3 pt-2 pb-4 lg:hidden">
                <Detail p={p} rank={i + 1} s={s} difficulty={difficulty} teamCode={teamCode} />
              </div>
            )}
          </li>
        ))}
      </ol>
      <aside aria-label="Selected player" className="hidden flex-col gap-4 lg:sticky lg:top-6 lg:flex">
        {active && <Detail p={active} rank={activeIndex + 1} s={s} difficulty={difficulty} teamCode={teamCode} />}
        <ModelTile />
      </aside>
    </div>
  );

  return (
    <div className="pt-14 pb-24">
      <SectionHead title="Expected points" id="c-title" count={count}>
        {s.selected.length > 0 && (
          <button type="button" className="ui-caption hover:text-(--text)" onClick={s.clearSelection}>
            Clear {s.selected.length}
          </button>
        )}
        <button ref={compareButton} type="button" className="ui-btn" disabled={!s.canCompare} onClick={s.openCompare}>
          {s.canCompare ? `Compare ${s.selected.length}` : "Compare"}
        </button>
      </SectionHead>
      <div className="flex flex-col gap-3 py-6">
        <SearchBox value={query} onChange={setQuery} />
        <FilterBar s={s} />
      </div>
      <p className="sr-only" aria-live="polite">
        {s.selectionFull ? `${MAX_COMPARE} players selected, the most you can compare.` : ""}
      </p>
      {s.comparing && (
        <div className="ui-card mb-8 p-7">
          <ComparePanel
            names={s.comparing}
            onClose={() => {
              s.closeCompare();
              compareButton.current?.focus();
            }}
          />
        </div>
      )}
      {search.searching ? (
        search.hits === null ? (
          <p className="py-20 text-center text-[15px] text-(--text-3)" role={search.error ? "alert" : undefined}>
            {search.error ? `Couldn't search players: ${search.error.message}` : "Searching…"}
          </p>
        ) : players.length === 0 ? (
          <p className="py-20 text-center text-[15px] text-(--text-3)">No players match “{query.trim()}” with these filters.</p>
        ) : (
          list
        )
      ) : (
        <Status s={s}>{list}</Status>
      )}
      <p className="ui-caption mt-8 max-w-[80ch] leading-[1.6] font-normal">{NOTE}</p>
      <div className="mt-8 lg:hidden">
        <ModelTile />
      </div>
      <section aria-labelledby="c-ask" className="mt-(--c-section-gap)">
        <SectionHead id="c-ask" title="Ask the scout" />
        <Chat className="mt-6 [&_h2]:sr-only" />
      </section>
    </div>
  );
}
