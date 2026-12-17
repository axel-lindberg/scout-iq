/**
 * Variant D (own suggestion): an editorial data page. The headline and lede are written from the
 * numbers, the filters read as a sentence, the top five get big serif numerals, and the main
 * figure is a five-gameweek heatmap (grade colours) with the total as a bar, like a newspaper graphic.
 */
import { useRef } from "react";
import type { Player } from "../../../api/endpoints";
import { useStatus } from "../../../api/queries";
import { AvailabilityBadge } from "../../../components/AvailabilityBadge";
import { ChatPanel } from "../../../features/chat/ChatPanel";
import { ComparePanel } from "../../../features/compare/ComparePanel";
import { POSITIONS } from "../../../features/predictions/filterValues";
import { LEVEL_FILL } from "../../../lib/difficulty";
import { GRADE_NAME } from "../../../lib/grade";
import { fixtureOf, perGw, useLeague, type League } from "../shared/data";
import { HORIZON, MAX_COMPARE, usePredictionsState, type PredictionsState } from "../shared/usePredictionsState";
import "./tokens.css";

const POS_WORD: Record<string, string> = { "": "all players", GK: "goalkeepers", DEF: "defenders", MID: "midfielders", FWD: "forwards" };

function Sentence({ s }: { s: PredictionsState }) {
  return (
    <p role="group" aria-label="Filters" className="font-(family-name:--d-serif) text-[19px] leading-[2] text-ink">
      Showing{" "}
      <select
        aria-label="Position"
        className="d-field"
        value={s.filters.position}
        onChange={(e) => {
          s.setFilter({ position: e.target.value });
        }}
      >
        <option value="">{POS_WORD[""]}</option>
        {POSITIONS.map((p) => (
          <option key={p} value={p}>
            {POS_WORD[p]}
          </option>
        ))}
      </select>{" "}
      priced up to £
      <input
        aria-label="Max £m"
        className="d-field w-[3.2em] text-center tabular-nums"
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
      m, from{" "}
      <input
        aria-label="Team"
        className="d-field w-[5.5em]"
        type="text"
        autoComplete="off"
        placeholder="any club"
        value={s.filters.team}
        onChange={(e) => {
          s.setFilter({ team: e.target.value });
        }}
      />
      , ranked by{" "}
      <select
        aria-label="Rank by"
        className="d-field"
        value={s.filters.rankBy}
        onChange={(e) => {
          s.setFilter({ rankBy: e.target.value === "horizon" ? "horizon" : "next" });
        }}
      >
        <option value="next">the next gameweek</option>
        <option value="horizon">the next {HORIZON} gameweeks</option>
      </select>
      .{" "}
      <span className="d-smallcaps text-muted" aria-live="polite">
        {s.updating ? "Updating…" : ""}
      </span>
    </p>
  );
}

function Lede({ s }: { s: PredictionsState }) {
  const top = s.players[0];
  if (!top) return null;
  const best5 = [...s.players].sort((a, b) => (b.expected_points_horizon_adjusted ?? 0) - (a.expected_points_horizon_adjusted ?? 0))[0];
  const same = best5 === undefined || best5.full_name === top.full_name;
  return (
    <>
      <h2 id="d-title" className="font-(family-name:--d-serif) text-[clamp(2.1rem,5vw,3.6rem)] leading-[1.04] font-bold tracking-[-0.02em] text-balance">
        {same ? `${top.name} leads the week and the run-in` : `${top.name} leads the week; ${best5.name} owns the next ${HORIZON}`}
      </h2>
      <p className="mt-4 max-w-(--d-measure) font-(family-name:--d-serif) text-[19px] leading-[1.55] text-ink/85">
        <span className="float-left mt-1.5 mr-2 font-(family-name:--d-serif) text-[3.4em] leading-[0.8] font-bold text-accent">{top.name.charAt(0)}</span>
        {top.name.slice(1)} ({top.team}) is expected to score {top.expected_points_adjusted.toFixed(1)} points against {top.fixtures || "no one"}, the
        most of any player shown.
        {best5?.expected_points_horizon_adjusted != null &&
          ` Over the next ${HORIZON} gameweeks, ${best5.name} totals ${best5.expected_points_horizon_adjusted.toFixed(1)}.`}{" "}
        The model is typically off by about 1.9 points a match, so gaps smaller than that are closer to ties than verdicts.
      </p>
    </>
  );
}

function TopFive({ s }: { s: PredictionsState }) {
  return (
    <section aria-labelledby="d-top" className="border-t-2 border-(--d-rule) pt-3">
      <h3 id="d-top" className="d-smallcaps">
        This week's five
      </h3>
      <ol className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-5">
        {s.players.slice(0, 5).map((p, i) => (
          <li key={p.full_name} className="flex items-baseline gap-3 border-b border-line pb-3 sm:block sm:border-0 sm:border-l sm:pb-0 sm:pl-4 sm:first:border-l-0 sm:first:pl-0">
            <span className="font-(family-name:--d-serif) text-[44px] leading-none font-bold text-accent tabular-nums sm:block">{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-(family-name:--d-serif) text-[19px] leading-tight font-bold">{p.name}</span>
              <span className="d-smallcaps block text-muted">
                {p.team} · {p.position} · {p.fixtures}
              </span>
            </span>
            <span className="font-(family-name:--d-serif) text-[22px] tabular-nums sm:mt-1 sm:block">{p.expected_points_adjusted.toFixed(1)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Heatmap({ s, league }: { s: PredictionsState; league: League }) {
  const hmax = Math.max(1, ...s.players.map((p) => p.expected_points_horizon_adjusted ?? 0));
  return (
    <figure className="m-0">
      <figcaption className="mb-3 flex flex-wrap items-baseline justify-between gap-2 border-t-2 border-(--d-rule) pt-3">
        <span>
          <span className="d-smallcaps text-accent">Figure 1</span>{" "}
          <span className="font-(family-name:--d-serif) text-[22px] font-bold">The {HORIZON}-week horizon</span>
          <span className="block font-(family-name:--d-serif) text-[15px] text-muted italic">
            Expected points per gameweek; shade = rank against every player in contention that week.
          </span>
        </span>
      </figcaption>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse font-(family-name:--d-sans) text-[13px]">
          <caption className="sr-only">
            Players ranked by expected points with the next {HORIZON} gameweeks. Select 2 to {MAX_COMPARE} players to compare them.
          </caption>
          <thead>
            <tr className="d-smallcaps border-b border-(--d-rule) text-left text-muted [&>th]:pb-2 [&>th]:font-semibold">
              <th scope="col" className="sticky left-0 z-[1] w-7 bg-bg">
                <span className="sr-only">Compare</span>
              </th>
              <th scope="col" className="sticky left-7 z-[1] bg-bg">
                Player
              </th>
              {s.gameweeks.map((gw) => (
                <th key={gw} scope="col" className="px-0.5 text-center">
                  GW{gw}
                </th>
              ))}
              <th scope="col" className="pl-3">
                {s.gameweeks.length} GWs
              </th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody className={s.isPlaceholderData ? "opacity-60" : ""}>
            {s.players.map((p, i) => (
              <Row key={`${p.full_name}-${p.team}`} p={p} rank={i + 1} s={s} league={league} hmax={hmax} />
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted">
        {([1, 2, 3, 4, 5] as const).map((l) => (
          <span key={l} className="inline-flex items-center gap-1.5">
            <span className={`inline-block h-3 w-5 ${LEVEL_FILL[l]}`} aria-hidden="true" />
            {GRADE_NAME[l]}
          </span>
        ))}
      </p>
      <p className="mt-1 font-(family-name:--d-serif) text-[13px] text-muted italic">
        Source: scout-iq LightGBM model, retrained before every gameweek. xPts include each player's chance of playing. Later weeks
        use today's form; doubles add both fixtures, blanks are 0.
      </p>
    </figure>
  );
}

function Row({ p, rank, s, league, hmax }: { p: Player; rank: number; s: PredictionsState; league: League; hmax: number }) {
  const checked = s.isSelected(p.full_name);
  const xs = perGw(p, s.gameweeks);
  const total = p.expected_points_horizon_adjusted ?? xs.reduce((a, b) => a + b, 0);
  const bg = "bg-bg group-data-[selected=true]:bg-accent-soft";
  return (
    <tr data-selected={checked} className="group border-b border-line data-[selected=true]:bg-accent-soft">
      <td className={`sticky left-0 z-[1] py-1 ${bg}`}>
        <input
          type="checkbox"
          className="d-check align-middle"
          aria-label={`Select ${p.name} to compare`}
          checked={checked}
          disabled={!checked && s.selectionFull}
          onChange={(e) => {
            s.toggle(p.full_name, e.target.checked);
          }}
        />
      </td>
      <td className={`sticky left-7 z-[1] py-1.5 pr-3 whitespace-nowrap ${bg}`}>
        <span className="mr-2 inline-block w-5 text-right text-muted tabular-nums">{rank}</span>
        <span className="font-(family-name:--d-serif) text-[16px] font-bold">{p.name}</span>{" "}
        <span className="text-[11.5px] text-muted max-sm:block max-sm:pl-7">
          {p.team} · {p.position} · £{p.price.toFixed(1)}
        </span>
      </td>
      {s.gameweeks.map((gw, i) => {
        const x = xs[i] ?? 0;
        const level = league.grade(gw, x);
        const fx = fixtureOf(p, gw, i);
        return (
          <td key={gw} className="px-0.5 py-0.5" title={level ? GRADE_NAME[level] : undefined}>
            <span className={`flex h-9 min-w-[64px] flex-col items-center justify-center ${level ? LEVEL_FILL[level] : "bg-surface-2"}`}>
              <span className="text-[13.5px] leading-none font-semibold tabular-nums">{x.toFixed(1)}</span>
              <span className="mt-0.5 text-[10px] leading-none opacity-80">{fx || "blank"}</span>
            </span>
          </td>
        );
      })}
      <td className="pl-3">
        <span className="flex items-center gap-2">
          <span className="w-9 text-right font-(family-name:--d-serif) text-[16px] font-bold tabular-nums">{total.toFixed(1)}</span>
          <span className="h-2.5 w-24 bg-surface-2" aria-hidden="true">
            <span className="block h-full bg-ink" style={{ width: `${(100 * total) / hmax}%` }} />
          </span>
        </span>
      </td>
      <td className="pl-2">
        <AvailabilityBadge player={p} />
      </td>
    </tr>
  );
}

function Methodology() {
  const { data } = useStatus();
  const card = data?.model_card;
  const mae = card?.mae?.LightGBM;
  const base = card?.mae?.["season average to date"];
  const cap = card?.captain_points_per_gw?.LightGBM;
  const capBase = card?.captain_points_per_gw?.["season average to date"];
  if (mae === undefined) return null;
  return (
    <section aria-label="Model evaluation" className="border-t-2 border-(--d-rule) pt-3">
      <h3 className="d-smallcaps">How good is the model?</h3>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 border-b border-line pb-4">
        <div>
          <dt className="text-[12px] text-muted">Average error</dt>
          <dd className="font-(family-name:--d-serif) text-[30px] leading-none font-bold tabular-nums">{mae.toFixed(2)}</dd>
          {base !== undefined && <dd className="text-[12px] text-muted italic">vs {base.toFixed(2)} for the season average</dd>}
        </div>
        {cap !== undefined && (
          <div>
            <dt className="text-[12px] text-muted">Captain points / GW</dt>
            <dd className="font-(family-name:--d-serif) text-[30px] leading-none font-bold tabular-nums">{cap.toFixed(2)}</dd>
            {capBase !== undefined && <dd className="text-[12px] text-muted italic">vs {capBase.toFixed(2)}</dd>}
          </div>
        )}
      </dl>
      {card?.test_season && (
        <p className="mt-3 font-(family-name:--d-serif) text-[14px] leading-[1.5] text-muted">
          Tested {card.evaluation} on the {card.test_season} season, for players who had recently played.
        </p>
      )}
    </section>
  );
}

export function VariantD() {
  const s = usePredictionsState();
  const league = useLeague();
  const compareButton = useRef<HTMLButtonElement>(null);
  return (
    <article aria-labelledby="d-title" className="mx-auto max-w-[1240px] pt-4 pb-16 sm:pt-8">
      <p className="d-smallcaps flex flex-wrap justify-between gap-2 border-y border-(--d-rule) py-1.5">
        <span>The Scout · Predictions</span>
        <span className="text-muted">{s.data ? `Gameweek ${s.data.gameweek} · ${s.data.season}` : ""}</span>
      </p>
      <div className="mt-8 grid gap-(--d-gap) lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          {s.players.length > 0 ? (
            <Lede s={s} />
          ) : (
            <h2 id="d-title" className="font-(family-name:--d-serif) text-[clamp(2.1rem,5vw,3.6rem)] leading-[1.04] font-bold">
              Expected points
            </h2>
          )}
          <div className="mt-6 border-t border-line pt-3">
            <Sentence s={s} />
          </div>
        </div>
        <aside className="flex flex-col gap-6">
          <Methodology />
        </aside>
      </div>

      {s.isPending ? (
        <p className="mt-10 font-(family-name:--d-serif) text-muted italic">Loading predictions…</p>
      ) : s.error ? (
        <p role="alert" className="mt-10 text-bad">
          Couldn't load predictions: {s.error.message}{" "}
          <button type="button" className="ml-2 underline" onClick={() => void s.refetch()}>
            Retry
          </button>
        </p>
      ) : s.players.length === 0 ? (
        <p className="mt-10 font-(family-name:--d-serif) text-muted italic">No players match these filters.</p>
      ) : (
        <div className="mt-10 grid gap-(--d-gap) lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="flex min-w-0 flex-col gap-10">
            <TopFive s={s} />
            <div className="flex flex-wrap items-center gap-3">
              <button
                ref={compareButton}
                type="button"
                disabled={!s.canCompare}
                className="d-press d-smallcaps border border-ink px-3 py-2 hover:bg-ink hover:text-bg disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-ink"
                onClick={s.openCompare}
              >
                {s.canCompare ? `Compare ${s.selected.length} players` : "Compare selected"}
              </button>
              {s.selected.length > 0 && (
                <button type="button" className="text-[13px] text-muted underline underline-offset-2" onClick={s.clearSelection}>
                  Clear {s.selected.length} selected
                </button>
              )}
              <p className="text-[13px] text-muted italic" aria-live="polite">
                {s.selectionFull ? `${MAX_COMPARE} players selected, the most you can compare.` : "Tick 2 to 4 rows in the figure to compare them."}
              </p>
            </div>
            {s.comparing && (
              <div className="border-y-2 border-(--d-rule) py-4">
                <ComparePanel
                  names={s.comparing}
                  onClose={() => {
                    s.closeCompare();
                    compareButton.current?.focus();
                  }}
                />
              </div>
            )}
            <Heatmap s={s} league={league} />
          </div>
          <aside aria-label="Ask the scout" className="border-t-2 border-(--d-rule) pt-3 lg:sticky lg:top-4 lg:self-start [&>section]:rounded-none [&>section]:border-0 [&>section]:bg-transparent [&>section]:p-0 [&>section]:shadow-none">
            <ChatPanel />
          </aside>
        </div>
      )}
    </article>
  );
}
