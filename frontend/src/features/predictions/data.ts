/** Read-only helpers over the API's Player rows for the Predictions page. */
import { useMemo } from "react";
import type { Player } from "../../api/endpoints";
import { useFixtures, usePlayers } from "../../api/queries";
import type { FixtureTag } from "../../components/ui/Tag";
import { describe, label, levelOf } from "../../lib/difficulty";

/** xPts per gameweek in `gameweeks` order (0 for a blank); the next GW falls back to the top-level field. */
export function perGw(p: Player, gameweeks: readonly number[]): number[] {
  return gameweeks.map((gw, i) => {
    const g = p.gameweeks?.find((x) => x.gameweek === gw);
    if (g) return g.expected_points_adjusted;
    return i === 0 ? p.expected_points_adjusted : 0;
  });
}

/** The fixture text for one gameweek ("" for a blank). */
export function fixtureOf(p: Player, gw: number, index: number): string {
  const g = p.gameweeks?.find((x) => x.gameweek === gw);
  if (g) return g.fixtures;
  return index === 0 ? p.fixtures : "";
}

/**
 * Fixture tags with difficulty per team and gameweek, from `/api/fixtures` (overall mode, from the
 * team's point of view). Until it loads, tags fall back to the fixture text without a level.
 */
export function useFixtureTags() {
  const { data } = useFixtures();
  return useMemo(() => {
    const byTeam = new Map<string, Map<number, FixtureTag[]>>();
    for (const t of data?.teams ?? []) {
      byTeam.set(
        t.short_name,
        new Map(
          t.gameweeks.map((g) => [
            g.gameweek,
            g.fixtures.map((f) => ({ label: label(f), level: levelOf(f.overall), hint: describe(f, "overall") })),
          ]),
        ),
      );
    }
    return (p: Player, gw: number, index: number): FixtureTag[] => {
      const known = byTeam.get(p.team)?.get(gw);
      if (known) return known;
      const text = fixtureOf(p, gw, index);
      return text ? text.split(/,\s*/).map((l) => ({ label: l, level: null, hint: null })) : [];
    };
  }, [data]);
}

export type FixtureTagsOf = ReturnType<typeof useFixtureTags>;

/** Each team's FPL code (for shirts), from `/api/players`; null until it loads. */
export function useTeamCodes() {
  const { data } = usePlayers(true);
  return useMemo(() => {
    const codes = new Map<string, number>();
    for (const p of data?.players ?? []) if (p.team_code != null) codes.set(p.team, p.team_code);
    return (team: string): number | null => codes.get(team) ?? null;
  }, [data]);
}

export type TeamCodeOf = ReturnType<typeof useTeamCodes>;
