/**
 * What each mode measures, in real units: Overall = projected goal difference (xG − xG conceded),
 * Attack = xG, Defence = clean-sheet chance. A run adds them up (a double counts twice): goal
 * difference, goals and expected clean sheets. A blank adds nothing, or in Overall the worst fixture. Colours rank a fixture against every fixture in
 * the shown gameweeks: about 10% very easy, 20% easy, 40% medium, 20% hard, 10% very hard.
 */
import type { FixtureTeam, RatedFixture } from "../api/endpoints";
import type { Level, Mode, Order } from "./difficulty";

export const valueOf = (f: RatedFixture, mode: Mode): number =>
  mode === "overall" ? f.xg_for - f.xg_against : mode === "attack" ? f.xg_for : f.cs_chance;

/**
 * What a blank gameweek adds to a run. xG and clean sheets: 0, already worse than any match. Goal
 * difference: 0 would beat a negative fixture, so a blank counts as the worst fixture shown — in
 * FPL a blank is never better than playing.
 */
export function blankValue(teams: readonly FixtureTeam[], mode: Mode): number {
  if (mode !== "overall") return 0;
  const xs = teams.flatMap((t) => t.gameweeks.flatMap((c) => c.fixtures.map((f) => valueOf(f, mode))));
  return xs.length ? Math.min(0, ...xs) : 0;
}

/** A team's run: its fixtures' values added up (a double counts twice), plus `blank` per blank. */
export const runOf = (t: FixtureTeam, mode: Mode, blank = 0): number =>
  t.gameweeks.reduce((s, c) => s + (c.fixtures.length === 0 ? blank : c.fixtures.reduce((a, f) => a + valueOf(f, mode), 0)), 0);

/** "+0.4", "−0.2"; a value that rounds to zero is "0.0", never "−0.0". */
function signed(x: number, d: number): string {
  const r = Number(x.toFixed(d));
  return r === 0 ? (0).toFixed(d) : `${r > 0 ? "+" : "−"}${Math.abs(r).toFixed(d)}`;
}

/** A fixture's value as shown in a pill. */
export function formatValue(x: number, mode: Mode): string {
  if (mode === "overall") return signed(x, 1);
  if (mode === "attack") return x.toFixed(1);
  return `${String(Math.round(x * 100))}%`;
}

/** A run total. */
export function formatRun(x: number, mode: Mode): string {
  return mode === "overall" ? signed(x, 1) : x.toFixed(mode === "attack" ? 1 : 2);
}

export const RUN_LABEL: Record<Mode, { head: string; hint: string }> = {
  overall: { head: "Goal diff", hint: "Projected goal difference over the run: xG minus xG conceded, summed" },
  attack: { head: "xG", hint: "Expected goals over the run, summed" },
  defence: { head: "Clean sheets", hint: "Expected clean sheets over the run: the clean-sheet chances added up" },
};

export const MODES: { value: Mode; label: string }[] = [
  { value: "overall", label: "Overall" },
  { value: "attack", label: "Attack" },
  { value: "defence", label: "Defence" },
];

/** Cut-offs from every fixture's value: the 90th, 70th, 30th and 10th percentiles. */
export function cutsFor(teams: readonly FixtureTeam[], mode: Mode): number[] {
  const xs = teams.flatMap((t) => t.gameweeks.flatMap((c) => c.fixtures.map((f) => valueOf(f, mode)))).sort((a, b) => a - b);
  if (xs.length === 0) return [0, 0, 0, 0];
  const q = (p: number) => xs[Math.min(xs.length - 1, Math.floor(p * xs.length))] ?? 0;
  return [q(0.9), q(0.7), q(0.3), q(0.1)];
}

export function levelFor(x: number, cuts: readonly number[]): Level {
  const [a = 0, b = 0, c = 0, d = 0] = cuts;
  return x >= a ? 1 : x >= b ? 2 : x >= c ? 3 : x >= d ? 4 : 5;
}

export function sortByRun(teams: readonly FixtureTeam[], mode: Mode, order: Order, blank = blankValue(teams, mode)): FixtureTeam[] {
  const sign = order === "easiest" ? -1 : 1;
  return [...teams].sort((a, b) => sign * (runOf(a, mode, blank) - runOf(b, mode, blank)) || a.short_name.localeCompare(b.short_name));
}

/** The hover text: every number behind the colour. */
export function describeFixture(f: RatedFixture): string {
  return [
    `${f.home ? "Home" : "Away"} v ${f.opponent_name}`,
    `xG ${f.xg_for.toFixed(2)} · xG conceded ${f.xg_against.toFixed(2)}`,
    `Goal difference ${signed(f.xg_for - f.xg_against, 2)}`,
    `Clean sheet ${String(Math.round(f.cs_chance * 100))}%`,
  ].join("\n");
}
