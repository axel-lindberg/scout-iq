/**
 * Variant A, "the ranked table": a large title with the model's numbers as tiles, then one calm
 * table. Each row leads with the predicted points as the biggest number, with the fixture as a
 * difficulty tag, the next four gameweeks as quiet numbers and the five-gameweek total.
 */
import { useRef } from "react";
import { AvailabilityBadge } from "../../../components/AvailabilityBadge";
import { ComparePanel } from "../../../features/compare/ComparePanel";
import { NOTE, perGw, useDifficulty, useModelStats } from "../shared/data";
import { Chat, CompareCheck, FilterBar, FixtureTags, PlayerTags, SectionHead, Status } from "../shared/ui";
import { HORIZON, MAX_COMPARE, usePredictionsState, type PredictionsState } from "../shared/usePredictionsState";
import "./layout.css";

function Hero() {
  const m = useModelStats();
  const tiles: [string, string][] = m
    ? [
        [m.mae.toFixed(2), "Average error, points"],
        [m.improvement !== null ? `${(m.improvement * 100).toFixed(1)}%` : "–", "Better than the season average"],
        [m.captain !== null ? m.captain.toFixed(1) : "–", "Captain points per gameweek"],
      ]
    : [];
  return (
    <header className="pt-16 pb-(--a-section-gap) sm:pt-20">
      <p className="ui-caption">{m ? `Gameweek ${m.gameweek} · ${m.season}` : " "}</p>
      <h1 className="mt-3 text-(length:--a-hero-size) leading-[1.04] font-bold tracking-[-0.035em]">Expected points</h1>
      <p className="mt-4 max-w-[52ch] text-[19px] leading-[1.5] text-(--text-2)">
        Every player the model rates highest, adjusted for their chance of playing.
      </p>
      {tiles.length > 0 && (
        <dl aria-label="Model evaluation" className="mt-12 grid grid-cols-3 gap-3 sm:gap-4">
          {tiles.map(([v, l]) => (
            <div key={l} className="ui-tile flex flex-col-reverse justify-end gap-2 p-4 sm:p-6">
              <dt className="ui-caption">{l}</dt>
              <dd className="ui-xpts text-[26px] sm:text-[40px]">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </header>
  );
}

function Table({ s }: { s: PredictionsState }) {
  const difficulty = useDifficulty();
  const later = s.gameweeks.slice(1);
  const next = s.gameweeks[0] ?? 0;
  return (
    <div className="-mx-3 overflow-x-auto">
      <table className="ui-table sm:min-w-[880px]">
        <caption className="sr-only">
          Players ranked by expected points {s.filters.rankBy === "horizon" ? `over the next ${HORIZON} gameweeks` : "for the next gameweek"}. Select 2 to{" "}
          {MAX_COMPARE} players to compare them.
        </caption>
        <thead>
          <tr>
            <th scope="col" className="w-8">
              <span className="sr-only">Compare</span>
            </th>
            <th scope="col" className="w-8 text-right max-sm:hidden">
              #
            </th>
            <th scope="col">Player</th>
            <th scope="col" className="max-sm:hidden">Fixture</th>
            <th scope="col" className="text-right max-sm:hidden">
              Price
            </th>
            <th scope="col" className="text-right">
              xPts
            </th>
            {later.map((gw) => (
              <th key={gw} scope="col" className="text-right max-sm:hidden">
                GW{gw}
              </th>
            ))}
            {later.length > 0 && (
              <th scope="col" className="text-right">
                {HORIZON} GWs
              </th>
            )}
            <th scope="col" className="max-sm:hidden">Status</th>
          </tr>
        </thead>
        <tbody>
          {s.players.map((p, i) => {
            const xs = perGw(p, s.gameweeks);
            return (
              <tr key={`${p.full_name}-${p.team}`} data-selected={s.isSelected(p.full_name)}>
                <td>
                  <CompareCheck p={p} s={s} />
                </td>
                <td className="ui-num text-right text-[14px] text-(--text-3) max-sm:hidden">{i + 1}</td>
                <td>
                  <span className="flex flex-col gap-1.5">
                    <span className="text-[16px] font-semibold tracking-[-0.01em] whitespace-nowrap">{p.name}</span>
                    <span className="flex flex-wrap gap-1">
                      <PlayerTags p={p} />
                      <span className="sm:hidden">
                        <FixtureTags tags={difficulty(p, next, 0)} />
                      </span>
                    </span>
                  </span>
                </td>
                <td className="max-sm:hidden">
                  <FixtureTags tags={difficulty(p, next, 0)} />
                </td>
                <td className="ui-num text-right text-[15px] text-(--text-2) max-sm:hidden">£{p.price.toFixed(1)}</td>
                <td className="text-right">
                  <span className="ui-xpts text-[28px]">{p.expected_points_adjusted.toFixed(1)}</span>
                </td>
                {later.map((gw, k) => (
                  <td key={gw} className="ui-num text-right text-[15px] text-(--text-2) max-sm:hidden">
                    {(xs[k + 1] ?? 0).toFixed(1)}
                  </td>
                ))}
                {later.length > 0 && (
                  <td className="ui-num text-right text-[17px] font-semibold">{p.expected_points_horizon_adjusted?.toFixed(1) ?? "–"}</td>
                )}
                <td className="max-sm:hidden">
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

export function VariantA() {
  const s = usePredictionsState();
  const compareButton = useRef<HTMLButtonElement>(null);
  return (
    <div className="pb-24">
      <Hero />
      <section aria-labelledby="a-players">
        <SectionHead id="a-players" title="Players" count={s.data ? `${s.players.length} players` : undefined}>
          {s.selected.length > 0 && (
            <button type="button" className="ui-caption hover:text-(--text)" onClick={s.clearSelection}>
              Clear
            </button>
          )}
          <button ref={compareButton} type="button" className="ui-btn" disabled={!s.canCompare} onClick={s.openCompare}>
            {s.canCompare ? `Compare ${s.selected.length}` : "Compare"}
          </button>
        </SectionHead>
        <FilterBar s={s} className="py-6" />
        <p className="sr-only" aria-live="polite">
          {s.selectionFull ? `${MAX_COMPARE} players selected, the most you can compare.` : ""}
        </p>
        {s.comparing && (
          <div className="ui-card mb-6 p-7">
            <ComparePanel
              names={s.comparing}
              onClose={() => {
                s.closeCompare();
                compareButton.current?.focus();
              }}
            />
          </div>
        )}
        <Status s={s}>
          <Table s={s} />
        </Status>
        <p className="ui-caption mt-6 max-w-[80ch] leading-[1.6] font-normal">{NOTE}</p>
      </section>
      <section aria-labelledby="a-ask" className="mt-(--a-section-gap)">
        <SectionHead id="a-ask" title="Ask the scout" />
        <Chat className="mt-6 [&_h2]:sr-only" />
      </section>
    </div>
  );
}
