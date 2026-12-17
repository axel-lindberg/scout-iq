/**
 * Variant B: data-dense analyst dashboard. A KPI strip, filters in a sidebar with a summary of
 * the list, and a compact sortable table where every gameweek is a colour-graded heat cell, with a
 * sparkline of the outlook and value per £m. Chat sits in a third column on very wide screens.
 */
import { useId, useMemo, useRef, useState } from "react";
import type { Player } from "../../../api/endpoints";
import { useStatus } from "../../../api/queries";
import { AvailabilityBadge } from "../../../components/AvailabilityBadge";
import { ChatPanel } from "../../../features/chat/ChatPanel";
import { ComparePanel } from "../../../features/compare/ComparePanel";
import { POSITIONS } from "../../../features/predictions/filterValues";
import { LEVEL_FILL } from "../../../lib/difficulty";
import { GRADE_NAME } from "../../../lib/grade";
import { fixtureOf, perGw, useLeague, type League } from "../shared/data";
import { Sparkline } from "../shared/Sparkline";
import { HORIZON, MAX_COMPARE, usePredictionsState, type PredictionsState } from "../shared/usePredictionsState";
import "./tokens.css";

type SortKey = "rank" | "name" | "price" | "xpts" | "total" | "value" | "chance";
type Sort = { key: SortKey; desc: boolean };

const SORTERS: Record<SortKey, (p: Player) => number | string> = {
  rank: () => 0,
  name: (p) => p.name,
  price: (p) => p.price,
  xpts: (p) => p.expected_points_adjusted,
  total: (p) => p.expected_points_horizon_adjusted ?? 0,
  value: (p) => p.expected_points_adjusted / p.price,
  chance: (p) => p.chance_of_playing,
};

function Panel({ title, children, className = "" }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={`rounded-(--b-radius) border border-line bg-surface ${className}`}>
      {title && (
        <h3 className="border-b border-line px-3 py-2 text-[11px] font-semibold tracking-[0.06em] text-muted uppercase">{title}</h3>
      )}
      {children}
    </section>
  );
}

function Kpis({ s }: { s: PredictionsState }) {
  const { data } = useStatus();
  const card = data?.model_card;
  const mae = card?.mae?.LightGBM;
  const base = card?.mae?.["season average to date"];
  const cap = card?.captain_points_per_gw?.LightGBM;
  const capBase = card?.captain_points_per_gw?.["season average to date"];
  const xs = s.players.map((p) => p.expected_points_adjusted);
  const top = s.players[0];
  const tiles: { label: string; value: string; note: string; tone?: "good" }[] = [
    { label: "MAE", value: mae?.toFixed(3) ?? "–", note: base ? `baseline ${base.toFixed(3)}` : "" },
    {
      label: "vs baseline",
      value: mae && base ? `${(((mae - base) / base) * 100).toFixed(1)}%` : "–",
      note: "lower is better",
      tone: "good",
    },
    { label: "Captain pts/GW", value: cap?.toFixed(2) ?? "–", note: capBase ? `baseline ${capBase.toFixed(2)}` : "" },
    { label: "Top xPts", value: top ? top.expected_points_adjusted.toFixed(2) : "–", note: top ? `${top.name}, ${top.team}` : "" },
    { label: "Mean xPts (shown)", value: xs.length ? (xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(2) : "–", note: `${xs.length} players` },
    { label: "Test season", value: card?.test_season ?? "–", note: "walk-forward" },
  ];
  return (
    <dl aria-label="Model evaluation" className="grid grid-cols-3 gap-px overflow-hidden rounded-(--b-radius) border border-line bg-line xl:grid-cols-6">
      {tiles.map((t) => (
        <div key={t.label} className="min-w-0 bg-surface px-2 py-1.5 sm:px-3 sm:py-2">
          <dt className="text-[10.5px] font-semibold tracking-[0.06em] text-muted uppercase">{t.label}</dt>
          <dd className={`font-(family-name:--b-mono) text-[16px] leading-tight sm:text-[20px] tabular-nums ${t.tone === "good" ? "text-[#15803d] dark:text-[#4ade80]" : ""}`}>
            {t.value}
          </dd>
          <dd className="truncate text-[11px] text-muted">{t.note}</dd>
        </div>
      ))}
    </dl>
  );
}

function Sidebar({ s, onCompare, compareRef }: { s: PredictionsState; onCompare: () => void; compareRef: React.RefObject<HTMLButtonElement | null> }) {
  const id = useId();
  const field = "h-7 w-full rounded-(--b-radius-sm) border border-line bg-surface-2 px-2 text-[12.5px] hover:border-accent";
  const byPos = POSITIONS.map((pos) => {
    const xs = s.players.filter((p) => p.position === pos).map((p) => p.expected_points_adjusted);
    return { pos, n: xs.length, avg: xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0 };
  });
  const maxAvg = Math.max(1, ...byPos.map((b) => b.avg));
  return (
    <div className="flex flex-col gap-(--b-gap)">
      <Panel title="Filters">
        <div className="grid grid-cols-2 gap-2 p-3 lg:grid-cols-1" role="group" aria-label="Filters">
          <div role="group" aria-label="Position" className="col-span-2 flex overflow-hidden rounded-(--b-radius-sm) border border-line lg:col-span-1">
            {["", ...POSITIONS].map((pos) => (
              <button
                key={pos || "all"}
                type="button"
                aria-pressed={s.filters.position === pos}
                className="b-press h-7 flex-1 border-r border-line text-[11.5px] font-medium text-muted last:border-0 hover:bg-surface-2 aria-pressed:bg-accent aria-pressed:text-on-accent"
                onClick={() => {
                  s.setFilter({ position: pos });
                }}
              >
                {pos || "All"}
              </button>
            ))}
          </div>
          <label className="flex flex-col gap-1 text-[11px] text-muted" htmlFor={`${id}-rank`}>
            Rank by
            <select
              id={`${id}-rank`}
              className={field}
              value={s.filters.rankBy}
              onChange={(e) => {
                s.setFilter({ rankBy: e.target.value === "horizon" ? "horizon" : "next" });
              }}
            >
              <option value="next">Next GW</option>
              <option value="horizon">Next {HORIZON} GWs</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[11px] text-muted" htmlFor={`${id}-price`}>
            Max £m
            <input
              id={`${id}-price`}
              className={`${field} font-(family-name:--b-mono) tabular-nums`}
              type="number"
              inputMode="decimal"
              min={3.5}
              max={16}
              step={0.5}
              placeholder="any"
              value={s.filters.maxPrice}
              onChange={(e) => {
                s.setFilter({ maxPrice: e.target.value });
              }}
            />
          </label>
          <label className="col-span-2 flex flex-col gap-1 text-[11px] text-muted lg:col-span-1" htmlFor={`${id}-team`}>
            Team
            <input
              id={`${id}-team`}
              className={field}
              type="text"
              autoComplete="off"
              placeholder="e.g. ARS"
              value={s.filters.team}
              onChange={(e) => {
                s.setFilter({ team: e.target.value });
              }}
            />
          </label>
        </div>
      </Panel>
      <Panel title="Shown, by position" className="hidden lg:block">
        <table className="w-full text-[12px]">
          <caption className="sr-only">Players shown and their average xPts, by position</caption>
          <thead className="sr-only">
            <tr>
              <th scope="col">Position</th>
              <th scope="col">Players</th>
              <th scope="col">Average xPts</th>
            </tr>
          </thead>
          <tbody>
            {byPos.map((b) => (
              <tr key={b.pos}>
                <th scope="row" className="w-10 py-1 pl-3 text-left font-medium text-muted">
                  {b.pos}
                </th>
                <td className="w-6 font-(family-name:--b-mono) tabular-nums">{b.n}</td>
                <td className="py-1 pr-3">
                  <span className="flex items-center gap-2">
                    <span className="h-1.5 flex-1 rounded-sm bg-surface-2" aria-hidden="true">
                      <span className="block h-full rounded-sm bg-(--b-bar)" style={{ width: `${(100 * b.avg) / maxAvg}%` }} />
                    </span>
                    <span className="w-9 text-right font-(family-name:--b-mono) tabular-nums">{b.avg ? b.avg.toFixed(2) : "–"}</span>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
      <Panel title={`Compare (${s.selected.length}/${MAX_COMPARE})`} className={s.selected.length === 0 ? "hidden lg:block" : ""}>
        <div className="flex flex-col gap-2 p-3">
          {s.selected.length === 0 ? (
            <p className="text-[12px] text-muted">Tick 2 to {MAX_COMPARE} rows.</p>
          ) : (
            <ul className="flex flex-wrap gap-1">
              {s.selected.map((n) => (
                <li key={n} className="rounded-(--b-radius-sm) bg-accent-soft px-1.5 py-px text-[11.5px]">
                  {n}
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <button
              ref={compareRef}
              type="button"
              disabled={!s.canCompare}
              className="b-press h-7 flex-1 rounded-(--b-radius-sm) bg-accent px-2 text-[12px] font-semibold text-on-accent disabled:opacity-40"
              onClick={onCompare}
            >
              Compare
            </button>
            {s.selected.length > 0 && (
              <button type="button" className="b-press h-7 rounded-(--b-radius-sm) border border-line px-2 text-[12px]" onClick={s.clearSelection}>
                Clear
              </button>
            )}
          </div>
        </div>
      </Panel>
    </div>
  );
}

function HeatCell({ gw, x, fixture, league, fade }: { gw: number; x: number; fixture: string; league: League; fade: boolean }) {
  const level = league.grade(gw, x);
  const fill = level ? LEVEL_FILL[level] : "bg-surface-2";
  return (
    <td className="px-px py-px" title={`GW${gw} ${fixture || "blank"}${level ? ` · ${GRADE_NAME[level]}` : ""}`}>
      <span className={`flex h-[26px] min-w-[52px] flex-col justify-center rounded-(--b-radius-sm) px-1.5 text-right ${fill}`} style={fade ? { opacity: 0.92 } : undefined}>
        <span className="font-(family-name:--b-mono) text-[12px] leading-none tabular-nums">{x.toFixed(1)}</span>
        <span className="mt-px truncate text-[9.5px] leading-none opacity-80">{fixture || "blank"}</span>
      </span>
    </td>
  );
}

function SortHeader({ label, k, sort, setSort, className = "" }: { label: string; k: SortKey; sort: Sort; setSort: (s: Sort) => void; className?: string }) {
  const active = sort.key === k;
  return (
    <th scope="col" aria-sort={active ? (sort.desc ? "descending" : "ascending") : "none"} className={className}>
      <button
        type="button"
        className={`inline-flex items-center gap-0.5 hover:text-ink ${active ? "text-ink" : ""}`}
        onClick={() => {
          setSort(active ? { key: k, desc: !sort.desc } : { key: k, desc: k !== "name" });
        }}
      >
        {label}
        <span aria-hidden="true" className="w-2 text-[9px]">
          {active ? (sort.desc ? "▼" : "▲") : ""}
        </span>
      </button>
    </th>
  );
}

function Table({ s, league }: { s: PredictionsState; league: League }) {
  const [sort, setSort] = useState<Sort>({ key: "rank", desc: false });
  const rows = useMemo(() => {
    const ranked = s.players.map((p, i) => ({ p, rank: i + 1 }));
    if (sort.key === "rank") return sort.desc ? ranked.reverse() : ranked;
    const f = SORTERS[sort.key];
    return [...ranked].sort((a, b) => {
      const va = f(a.p);
      const vb = f(b.p);
      const c = typeof va === "string" ? va.localeCompare(String(vb)) : va - Number(vb);
      return sort.desc ? -c : c;
    });
  }, [s.players, sort]);
  const later = s.gameweeks.slice(1);
  const max = Math.max(1, ...s.players.map((p) => p.expected_points_adjusted));
  const sparkMax = Math.max(1, ...s.players.flatMap((p) => perGw(p, s.gameweeks)));
  const th = "[&_th]:sticky [&_th]:top-0 [&_th]:z-[2] [&_th]:bg-surface-2 [&_th]:px-2 [&_th]:py-1.5 [&_th]:font-semibold [&_th]:whitespace-nowrap";

  return (
    <div className="max-h-[calc(100dvh-140px)] overflow-auto rounded-(--b-radius) border border-line bg-surface">
      <table className="w-full sm:min-w-[1080px] border-collapse text-[12.5px]">
        <caption className="sr-only">
          Players ranked by expected points; columns can be sorted. Select 2 to {MAX_COMPARE} players to compare them.
        </caption>
        <thead>
          <tr className={`border-b border-line text-left text-[10.5px] tracking-[0.05em] text-muted uppercase ${th}`}>
            <th scope="col" className="sticky left-0 z-[3]! w-8">
              <span className="sr-only">Compare</span>
            </th>
            <SortHeader label="#" k="rank" sort={sort} setSort={setSort} className="w-8 text-right" />
            <SortHeader label="Player" k="name" sort={sort} setSort={setSort} className="sticky left-8 z-[3]!" />
            <th scope="col" className="max-sm:hidden">Pos</th>
            <SortHeader label="£m" k="price" sort={sort} setSort={setSort} className="text-right max-sm:hidden" />
            <th scope="col" className="max-sm:hidden">Fixture</th>
            <SortHeader label={`GW${s.gameweeks[0] ?? ""} xPts`} k="xpts" sort={sort} setSort={setSort} className="text-right" />
            {later.map((gw) => (
              <th key={gw} scope="col" className="text-right">
                GW{gw}
              </th>
            ))}
            {later.length > 0 && <SortHeader label={`Σ${later.length + 1}`} k="total" sort={sort} setSort={setSort} className="text-right" />}
            <th scope="col">Trend</th>
            <SortHeader label="xPts/£m" k="value" sort={sort} setSort={setSort} className="text-right" />
            <SortHeader label="Avail" k="chance" sort={sort} setSort={setSort} />
          </tr>
        </thead>
        <tbody className={s.isPlaceholderData ? "opacity-60" : ""}>
          {rows.map(({ p, rank }) => {
            const checked = s.isSelected(p.full_name);
            const xs = perGw(p, s.gameweeks);
            const bg = "bg-surface group-even:bg-(--b-zebra) group-hover:bg-accent-soft group-data-[selected=true]:bg-accent-soft";
            return (
              <tr key={`${p.full_name}-${p.team}`} data-selected={checked} className="group h-(--b-row) border-b border-line/60 [&>td]:px-2">
                <td className={`sticky left-0 z-[1] ${bg}`}>
                  <input
                    type="checkbox"
                    className="size-3.5 align-middle"
                    aria-label={`Select ${p.name} to compare`}
                    checked={checked}
                    disabled={!checked && s.selectionFull}
                    onChange={(e) => {
                      s.toggle(p.full_name, e.target.checked);
                    }}
                  />
                </td>
                <td className={`text-right font-(family-name:--b-mono) text-muted tabular-nums ${bg}`}>{rank}</td>
                <td className={`sticky left-8 z-[1] whitespace-nowrap ${bg}`}>
                  <span className="font-semibold">{p.name}</span> <span className="text-[11px] text-muted">{p.team}</span>
                  <span className="block text-[10.5px] text-muted sm:hidden">
                    {p.position} · £{p.price.toFixed(1)} · {p.fixtures}
                  </span>
                </td>
                <td className={`text-[11px] text-muted max-sm:hidden ${bg}`}>{p.position}</td>
                <td className={`text-right font-(family-name:--b-mono) tabular-nums max-sm:hidden ${bg}`}>{p.price.toFixed(1)}</td>
                <td className={`whitespace-nowrap max-sm:hidden ${bg}`}>{p.fixtures}</td>
                <td className={`whitespace-nowrap ${bg}`}>
                  <span className="flex items-center justify-end gap-1.5">
                    <span className="h-2 w-12 rounded-[1px] bg-surface-2" aria-hidden="true">
                      <span className="block h-full rounded-[1px] bg-(--b-bar)" style={{ width: `${(100 * p.expected_points_adjusted) / max}%` }} />
                    </span>
                    <span className="w-9 text-right font-(family-name:--b-mono) font-semibold tabular-nums">{p.expected_points_adjusted.toFixed(2)}</span>
                  </span>
                </td>
                {later.map((gw, i) => (
                  <HeatCell key={gw} gw={gw} x={xs[i + 1] ?? 0} fixture={fixtureOf(p, gw, i + 1)} league={league} fade={i > 1} />
                ))}
                {later.length > 0 && (
                  <td className={`text-right font-(family-name:--b-mono) font-semibold tabular-nums ${bg}`}>
                    {p.expected_points_horizon_adjusted?.toFixed(1) ?? "–"}
                  </td>
                )}
                <td className={`text-(--b-spark) ${bg}`}>
                  <Sparkline values={xs} max={sparkMax} />
                </td>
                <td className={`text-right font-(family-name:--b-mono) tabular-nums ${bg}`}>{(p.expected_points_adjusted / p.price).toFixed(2)}</td>
                <td className={`whitespace-nowrap ${bg}`}>
                  <AvailabilityBadge player={p} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Legend() {
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
      <span>Heat cells: xPts vs every player in contention that GW</span>
      {([1, 2, 3, 4, 5] as const).map((l) => (
        <span key={l} className="inline-flex items-center gap-1">
          <span className={`inline-block size-2.5 rounded-[2px] ${LEVEL_FILL[l]}`} aria-hidden="true" />
          {GRADE_NAME[l]}
        </span>
      ))}
    </p>
  );
}

export function VariantB() {
  const s = usePredictionsState();
  const league = useLeague();
  const compareButton = useRef<HTMLButtonElement>(null);
  return (
    <div className="flex flex-col gap-(--b-gap) text-[13px]">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[18px] font-semibold tracking-[-0.01em]">
          Expected points <span className="font-normal text-muted">· top {s.players.length} · ranked by {s.filters.rankBy === "horizon" ? `next ${HORIZON} GWs` : "next GW"}</span>
        </h2>
        <p className="font-(family-name:--b-mono) text-[11px] text-muted" aria-live="polite">
          {s.updating ? "● updating" : s.data ? "● live" : ""}
        </p>
      </div>
      <Kpis s={s} />
      <div className="grid items-start gap-(--b-gap) lg:grid-cols-[232px_minmax(0,1fr)] 2xl:grid-cols-[232px_minmax(0,1fr)_360px]">
        <Sidebar s={s} compareRef={compareButton} onCompare={s.openCompare} />
        <div className="flex min-w-0 flex-col gap-2">
          <p className="sr-only" aria-live="polite">
            {s.selectionFull ? `${MAX_COMPARE} players selected, the most you can compare.` : ""}
          </p>
          {s.comparing && (
            <Panel className="p-3">
              <ComparePanel
                names={s.comparing}
                onClose={() => {
                  s.closeCompare();
                  compareButton.current?.focus();
                }}
              />
            </Panel>
          )}
          {s.isPending ? (
            <Panel className="p-6 text-muted">Loading predictions…</Panel>
          ) : s.error ? (
            <Panel className="p-6">
              <p role="alert" className="text-bad">
                Couldn't load predictions: {s.error.message}{" "}
                <button type="button" className="ml-2 underline" onClick={() => void s.refetch()}>
                  Retry
                </button>
              </p>
            </Panel>
          ) : s.players.length === 0 ? (
            <Panel className="p-6 text-muted">No players match these filters.</Panel>
          ) : (
            <Table s={s} league={league} />
          )}
          <Legend />
          <p className="text-[11px] text-muted">
            xPts = model expected points × chance of playing. Typical error ≈ 1.9 pts per player per match: treat small gaps as
            ties. Later GWs use today's form with each fixture's opponent and venue. Doubles add both fixtures; blanks are 0.
          </p>
        </div>
        <div className="min-w-0 lg:col-span-2 2xl:col-span-1 2xl:sticky 2xl:top-4 [&>section]:rounded-(--b-radius)">
          <ChatPanel />
        </div>
      </div>
    </div>
  );
}
