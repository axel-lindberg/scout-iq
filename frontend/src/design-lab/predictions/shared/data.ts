/** Small read-only helpers over the API's Player rows, shared by the variants. */
import { useMemo } from "react";
import type { Player } from "../../../api/endpoints";
import { usePlayers } from "../../../api/queries";
import type { Level } from "../../../lib/difficulty";
import { gradeCuts, gradeOf } from "../../../lib/grade";

/** xPts per gameweek in `gameweeks` order (0 for a blank); the next GW falls back to the top-level field. */
export function perGw(p: Player, gameweeks: readonly number[]): number[] {
  return gameweeks.map((gw, i) => {
    const g = p.gameweeks?.find((x) => x.gameweek === gw);
    if (g) return g.expected_points_adjusted;
    return i === 0 ? p.expected_points_adjusted : 0;
  });
}

export function fixtureOf(p: Player, gw: number, index: number): string {
  const g = p.gameweeks?.find((x) => x.gameweek === gw);
  if (g) return g.fixtures;
  return index === 0 ? p.fixtures : "";
}

export const horizonTotal = (p: Player): number | null => p.expected_points_horizon_adjusted ?? null;

/**
 * League-wide context the predictions response doesn't carry: the grade cut-offs per gameweek (from
 * every player, as the My team pitch does) and each team's FPL code for shirts. Uses the existing
 * `/api/players` hook; while it loads, grades are null and shirts fall back to the plain one.
 */
export function useLeague() {
  const { data } = usePlayers(true);
  return useMemo(() => {
    const cuts = new Map<number, number[] | null>();
    const codes = new Map<string, number>();
    if (data) {
      data.gameweeks.forEach((gw, k) => {
        cuts.set(gw, gradeCuts(data.players.map((p) => p.expected_points[k] ?? 0)));
      });
      for (const p of data.players) if (p.team_code != null) codes.set(p.team, p.team_code);
    }
    return {
      grade: (gw: number, x: number): Level | null => {
        const c = cuts.get(gw);
        return c ? gradeOf(x, c) : null;
      },
      teamCode: (team: string): number | null => codes.get(team) ?? null,
    };
  }, [data]);
}

export type League = ReturnType<typeof useLeague>;
