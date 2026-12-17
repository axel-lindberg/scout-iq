import type { Player } from "../../api/endpoints";
import { Shirt } from "../../components/Shirt";
import { FixtureTags, Tag } from "../../components/ui/Tag";
import { availability } from "../../lib/format";
import { CompareCheck } from "./CompareCheck";
import type { FixtureTagsOf, TeamCodeOf } from "./data";
import { HORIZON } from "./filterValues";
import { isApproximate } from "./search";
import type { PredictionsState } from "./usePredictionsState";

interface Props {
  p: Player;
  rank: number;
  s: PredictionsState;
  /** Shown in the side card (wide screens). */
  active: boolean;
  /** Detail expanded under the row (phones). */
  open: boolean;
  onShow: () => void;
  fixtureTags: FixtureTagsOf;
  teamCode: TeamCodeOf;
}

export function PlayerTags({ p }: { p: Player }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Tag>{p.team}</Tag>
      <Tag>{p.position}</Tag>
    </span>
  );
}

/** One ranked player: compare tick, rank, shirt, name with tags, and xPts as the big number. */
export function PlayerRow({ p, rank, s, active, open, onShow, fixtureTags, teamCode }: Props) {
  const horizon = s.filters.rankBy === "horizon" && p.expected_points_horizon_adjusted != null;
  const value = horizon ? (p.expected_points_horizon_adjusted ?? 0) : p.expected_points_adjusted;
  const avail = availability(p);
  return (
    <div
      data-active={active}
      data-open={open}
      className="flex items-center gap-3 rounded-media px-3 transition-colors duration-300 hover:bg-surface-hover data-[open=true]:bg-accent-soft lg:data-[active=true]:bg-accent-soft"
    >
      <CompareCheck p={p} s={s} />
      <button
        type="button"
        aria-pressed={active}
        aria-expanded={open}
        onClick={onShow}
        className="ui-press flex min-w-0 flex-1 items-center gap-4 py-4 text-left"
      >
        <span className={`ui-num w-6 text-right text-[14px] text-muted ${active ? "lg:text-accent" : ""}`}>{rank}</span>
        <Shirt teamCode={teamCode(p.team)} isGoalkeeper={p.position === "GK"} size={34} className="shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-semibold tracking-[-0.01em]">{p.name}</span>
          <span className="mt-1.5 flex flex-wrap gap-1">
            <PlayerTags p={p} />
            <FixtureTags tags={fixtureTags(p, s.gameweeks[0] ?? 0, 0)} />
          </span>
        </span>
        {avail !== "fit" && (
          <span className={`ui-num text-[13px] ${avail === "out" ? "text-bad" : "text-warn"}`}>
            {isApproximate(p) ? p.status : `${p.chance_of_playing}%`}
          </span>
        )}
        <span className="text-right">
          <span className="ui-xpts block text-[24px]">{value.toFixed(1)}</span>
          <span className="ui-caption">{horizon ? `${HORIZON} GWs` : "xPts"}</span>
        </span>
      </button>
    </div>
  );
}
