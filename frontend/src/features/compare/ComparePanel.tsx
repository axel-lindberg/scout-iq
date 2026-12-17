/**
 * Compare 2-4 players head to head, compactly: a short table (a column per player, the best value
 * in each row in bold) beside one chart of their expected points per gameweek, where the lines
 * cross. Availability and news sit with each player's name (hover for the news).
 */
import { useEffect, useRef } from "react";
import type { ComparedPlayer, Comparison } from "../../api/endpoints";
import { useComparison } from "../../api/queries";
import { AvailabilityBadge } from "../../components/AvailabilityBadge";
import { MultiTrendChart, SeriesKey } from "../../components/ui/MultiTrendChart";

interface Props {
  names: string[];
  onClose: () => void;
}

/** The gameweeks covered by any player, in order. */
function gameweeksOf(players: readonly ComparedPlayer[]): number[] {
  const all = new Set(players.flatMap((p) => (p.gameweeks ?? []).map((g) => g.gameweek)));
  return [...all].sort((a, b) => a - b);
}

/** xPts (× chance of playing) per gameweek, 0 for a blank; the next GW falls back to the top level. */
function perGw(p: ComparedPlayer, gws: readonly number[]): { value: number; fixture: string }[] {
  return gws.map((gw, i) => {
    const g = p.gameweeks?.find((x) => x.gameweek === gw);
    if (g) return { value: g.expected_points_adjusted, fixture: g.fixtures };
    return i === 0 ? { value: p.expected_points_adjusted, fixture: p.fixtures } : { value: 0, fixture: "" };
  });
}

interface Row {
  label: string;
  hint?: string;
  values: (number | null)[];
  format: (x: number) => string;
}

/** Indices of the best value in a row, when the players differ (no marks for a tie across all). */
function bestOf(values: readonly (number | null)[]): Set<number> {
  const xs = values.map((v) => (v === null ? null : Math.round(v * 100) / 100));
  const known = xs.filter((v): v is number => v !== null);
  if (known.length < 2) return new Set();
  const top = Math.max(...known);
  if (known.every((v) => v === top)) return new Set();
  return new Set(xs.flatMap((v, i) => (v === top ? [i] : [])));
}

/** What the backend couldn't match: names it can't tell apart, and names it doesn't know. */
function MatchProblems({ data }: { data: Comparison }) {
  const ambiguous = Object.entries(data.ambiguous ?? {});
  const notFound = data.not_found ?? [];
  if (!ambiguous.length && !notFound.length) return null;
  return (
    <div role="status" className="mb-5 space-y-1 rounded-[16px] bg-warn-soft px-4 py-3 text-[13px] text-ink">
      {ambiguous.map(([name, options]) => (
        <p key={name}>
          <strong>“{name}”</strong> matches several players: {options.join(", ")}. Not shown.
        </p>
      ))}
      {notFound.length > 0 && (
        <p>
          <strong>Not found:</strong> {notFound.map((n) => `“${n}”`).join(", ")} (not in this season's squads).
        </p>
      )}
    </div>
  );
}

function HeadToHead({ players }: { players: ComparedPlayer[] }) {
  const gws = gameweeksOf(players);
  const per = players.map((p) => perGw(p, gws));
  const horizon = players.map((p, i) => p.expected_points_horizon_adjusted ?? (per[i] ?? []).reduce((a, g) => a + g.value, 0));
  const n = Math.max(1, gws.length);
  const rows: Row[] = [
    { label: "Next GW", values: players.map((p) => p.expected_points_adjusted), format: (x) => x.toFixed(1) },
    { label: `Next ${String(n)} GWs`, values: horizon, format: (x) => x.toFixed(1) },
    {
      label: "Per £m",
      hint: `Expected points over the next ${n > 1 ? `${String(n)} gameweeks` : "gameweek"} per £1m of price`,
      values: players.map((p, i) => (p.price > 0 ? (horizon[i] ?? 0) / p.price : null)),
      format: (x) => x.toFixed(2),
    },
    { label: "Form", hint: "Average points per match, last 5", values: players.map((p) => p.recent_form.avg_points_last5), format: (x) => x.toFixed(1) },
    { label: "Minutes", hint: "Average minutes per match, last 3", values: players.map((p) => p.recent_form.avg_minutes_last3), format: (x) => x.toFixed(0) },
  ];

  return (
    <div className="grid items-start gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="-mx-2 overflow-x-auto px-2 lg:order-2">
        <table style={{ minWidth: 96 + players.length * 92 }} className="w-full table-fixed border-collapse text-[14px]">
          <caption className="sr-only">Head to head; the best value in each row is marked.</caption>
          <colgroup>
            <col className="w-[96px]" />
            {players.map((p) => (
              <col key={p.full_name} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <td />
              {players.map((p, i) => (
                <th key={`${p.full_name}-${p.team}`} scope="col" className="pb-2 text-right align-bottom font-normal">
                  <article aria-label={p.name} className="flex flex-col items-end">
                    <SeriesKey index={i} />
                    <span className="mt-1 max-w-full text-[13px] leading-tight font-semibold break-words text-ink">{p.name}</span>
                    <span className="text-[11px] text-muted">
                      {p.team} · £{p.price.toFixed(1)}m
                    </span>
                    {p.chance_of_playing < 100 && <AvailabilityBadge player={p} />}
                  </article>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const best = bestOf(r.values);
              return (
                <tr key={r.label} className="border-t border-divider">
                  <th scope="row" className="h-10 text-left font-normal text-ink-2" title={r.hint}>
                    {r.label}
                  </th>
                  {r.values.map((v, i) => (
                    <td key={i} className="h-10 text-right">
                      <span className={`ui-num ${best.has(i) ? "font-semibold text-ink" : "text-muted"}`}>
                        {v === null ? "–" : r.format(v)}
                        {best.has(i) && <span className="sr-only"> (best)</span>}
                      </span>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {gws.length > 1 && (
        <MultiTrendChart
          gameweeks={gws}
          series={players.map((p, i) => ({ name: p.name, values: (per[i] ?? []).map((g) => g.value), fixtures: (per[i] ?? []).map((g) => g.fixture) }))}
          label={`Expected points per gameweek: ${players.map((p) => p.name).join(", ")}`}
        />
      )}
    </div>
  );
}

export function ComparePanel({ names, onClose }: Props) {
  const { data, error, isPending } = useComparison(names);
  const panel = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus(); // move keyboard and screen-reader users to the result
  }, [names]);

  useEffect(() => {
    // Escape closes the comparison while focus is inside it.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && panel.current?.contains(document.activeElement)) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <section ref={panel} aria-labelledby="cmp-h">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h3 id="cmp-h" ref={heading} tabIndex={-1} className="text-[20px] font-semibold tracking-[-0.02em] outline-none">
          Comparison
        </h3>
        <button
          type="button"
          aria-label="Close comparison"
          className="ui-press grid size-9 place-items-center rounded-full text-ink-2 transition-colors duration-300 hover:bg-surface-hover hover:text-ink"
          onClick={onClose}
        >
          <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4">
            <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      {isPending && <p className="text-[14px] text-muted">Comparing…</p>}
      {error && (
        <p role="alert" className="text-[14px] text-bad">
          Couldn't compare players: {error.message}
        </p>
      )}
      {data && (
        <>
          <MatchProblems data={data} />
          {data.players.length > 0 ? <HeadToHead players={data.players} /> : <p className="text-[14px] text-muted">No players to compare.</p>}
        </>
      )}
    </section>
  );
}
