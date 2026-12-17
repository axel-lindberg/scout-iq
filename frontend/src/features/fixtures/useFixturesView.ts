/**
 * The Fixtures page's state: the data, the shareable URL state (mode, order, teams), the teams
 * sorted by their run and filtered, colour cut-offs for the mode, and lookups by short name.
 */
import { useMemo } from "react";
import { useSearchParams } from "react-router";
import type { FixtureTeam } from "../../api/endpoints";
import { useFixtures } from "../../api/queries";
import { readView, writeView, type View } from "../../lib/difficulty";
import { blankValue, cutsFor, MODES, sortByRun } from "../../lib/fixtureValues";

export function useFixturesView() {
  const q = useFixtures();
  const [params, setParams] = useSearchParams();
  const view = readView(params);
  const setView = (patch: Partial<View>) => {
    setParams(writeView({ ...view, ...patch }), { replace: true });
  };
  const teams = useMemo(() => q.data?.teams ?? [], [q.data]);
  const known = new Set(teams.map((t) => t.short_name));
  // No known club in the URL (an old link, ?teams=) means every team, not an empty table.
  const chosen = view.teams?.filter((t) => known.has(t)) ?? [];
  const selected = chosen.length === 0 ? null : chosen;
  const blank = blankValue(teams, view.mode);
  const sorted = sortByRun(teams, view.mode, view.order, blank);
  const cuts = cutsFor(teams, view.mode);
  const rows = sorted.filter((t) => selected === null || selected.includes(t.short_name));
  const byShort = useMemo(() => new Map(teams.map((t) => [t.short_name, t])), [teams]);
  const codeOf = (short: string) => byShort.get(short)?.code ?? null;
  const modeLabel = MODES.find((m) => m.value === view.mode)?.label ?? "Overall";
  return { ...q, view, setView, teams, sorted, rows, selected, codeOf, byShort, modeLabel, cuts, blank, gameweeks: q.data?.gameweeks ?? [] };
}

export type FixturesView = ReturnType<typeof useFixturesView>;

export const matchCount = (t: FixtureTeam) => t.gameweeks.reduce((s, c) => s + c.fixtures.length, 0);
