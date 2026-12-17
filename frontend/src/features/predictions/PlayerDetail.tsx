import type { Player } from "../../api/endpoints";
import { useComparison } from "../../api/queries";
import { AvailabilityBadge } from "../../components/AvailabilityBadge";
import { Shirt } from "../../components/Shirt";
import { FixtureTags, Tag } from "../../components/ui/Tag";
import { TrendChart } from "../../components/ui/TrendChart";
import { availability } from "../../lib/format";
import { fixtureOf, perGw, type FixtureTagsOf, type TeamCodeOf } from "./data";
import { HORIZON } from "./filterValues";
import { PlayerTags } from "./PlayerRow";
import { isApproximate } from "./search";
import type { PredictionsState } from "./usePredictionsState";

/** A search hit that isn't fit only knows "doubtful"/"out": fetch its exact chance and news. */
function useExact(p: Player): Player {
  const { data } = useComparison(isApproximate(p) ? [p.full_name] : null);
  const exact = data?.players.find((x) => x.full_name === p.full_name);
  return exact ? { ...p, chance_of_playing: exact.chance_of_playing, status: exact.status, news: exact.news } : p;
}

interface Props {
  p: Player;
  rank: number;
  s: PredictionsState;
  fixtureTags: FixtureTagsOf;
  teamCode: TeamCodeOf;
}

/** The chosen player: shirt, news, xPts front and centre, the trend and each gameweek's fixture. */
export function PlayerDetail({ p: shown, rank, s, fixtureTags, teamCode }: Props) {
  const p = useExact(shown);
  const xs = perGw(p, s.gameweeks);
  const selected = s.isSelected(p.full_name);
  return (
    <article aria-label={`${p.name} details`} className="ui-card p-6 sm:p-8">
      <div className="flex items-center gap-5">
        <span className="grid size-[104px] shrink-0 place-items-center rounded-media bg-surface-2">
          <Shirt teamCode={teamCode(p.team)} isGoalkeeper={p.position === "GK"} size={72} />
        </span>
        <div className="min-w-0">
          <p className="ui-caption text-accent">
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
      {p.news && availability(p) !== "fit" && <p className="mt-3 text-[14px] leading-[1.5] text-ink-2">{p.news}</p>}

      <div className="mt-8 flex items-end justify-between gap-6">
        <p>
          <span className="ui-xpts block text-[64px] text-accent">{p.expected_points_adjusted.toFixed(1)}</span>
          <span className="ui-caption mt-2 block">Expected points, next GW</span>
        </p>
        {p.expected_points_horizon_adjusted != null && (
          <p className="text-right">
            <span className="ui-num block text-[32px] leading-none font-semibold tracking-[-0.02em] text-ink-2">
              {p.expected_points_horizon_adjusted.toFixed(1)}
            </span>
            <span className="ui-caption mt-2 block">Next {HORIZON} GWs</span>
          </p>
        )}
      </div>

      {s.gameweeks.length > 1 && (
        <div className="mt-8">
          <TrendChart
            label={`${p.name}: expected points over the next ${s.gameweeks.length} gameweeks`}
            points={s.gameweeks.map((gw, i) => ({ gameweek: gw, value: xs[i] ?? 0, fixture: fixtureOf(p, gw, i) }))}
          />
        </div>
      )}

      <ol aria-label={`Next ${s.gameweeks.length} gameweeks`} className="mt-6 border-t border-divider">
        {s.gameweeks.map((gw, i) => (
          <li key={gw} className="grid grid-cols-[52px_minmax(0,1fr)_48px] items-center gap-3 border-b border-divider py-3.5">
            <span className="ui-caption">GW{gw}</span>
            <FixtureTags tags={fixtureTags(p, gw, i)} />
            <span className="ui-num text-right text-[17px] font-semibold">{(xs[i] ?? 0).toFixed(1)}</span>
          </li>
        ))}
      </ol>

      <div className="mt-8 flex flex-wrap gap-3">
        <button
          type="button"
          className="ui-btn-2 aria-pressed:border-accent aria-pressed:text-accent"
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
