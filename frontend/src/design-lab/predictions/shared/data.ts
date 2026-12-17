/** Small read-only helpers over the API's Player rows, shared by the variants. */
import { useMemo } from "react";
import type { Player } from "../../../api/endpoints";
import { useFixtures, usePlayers, useStatus } from "../../../api/queries";
import { describe, label, levelOf, type Level } from "../../../lib/difficulty";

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

/** One fixture as a tag: "CHE (H)" plus its difficulty for the player's team (null if unknown). */
export interface FixtureTag {
  label: string;
  level: Level | null;
  hint: string | null;
}

/**
 * Fixture difficulty per team and gameweek, from the existing `/api/fixtures` hook (overall mode,
 * from the team's point of view). Until it loads, tags fall back to the fixture text without a level.
 */
export function useDifficulty() {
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

export type Difficulty = ReturnType<typeof useDifficulty>;

/** The model card's headline numbers, or null before /api/status answers. */
export function useModelStats() {
  const { data } = useStatus();
  const card = data?.model_card;
  const mae = card?.mae?.LightGBM;
  if (!data || mae === undefined) return null;
  const base = card?.mae?.["season average to date"];
  return {
    gameweek: data.gameweek,
    season: data.season,
    testSeason: card?.test_season ?? null,
    mae,
    base: base ?? null,
    improvement: base ? (base - mae) / base : null,
    captain: card?.captain_points_per_gw?.LightGBM ?? null,
    captainBase: card?.captain_points_per_gw?.["season average to date"] ?? null,
  };
}


export const NOTE =
  "xPts = expected points × chance of playing. Typical error is about 1.9 points per player per match, so treat small differences as ties. Later gameweeks use today's form and only change the opponent and venue; a double adds both fixtures, a blank is 0.";

/** Each team's FPL code (for shirts), from the existing `/api/players` hook; null until it loads. */
export function useTeamCodes() {
  const { data } = usePlayers(true);
  return useMemo(() => {
    const codes = new Map<string, number>();
    for (const p of data?.players ?? []) if (p.team_code != null) codes.set(p.team, p.team_code);
    return (team: string): number | null => codes.get(team) ?? null;
  }, [data]);
}
