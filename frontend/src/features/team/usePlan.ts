/**
 * Everything the My team planner knows and can do, without markup: one draft per gameweek
 * (squad, lineup, armband), transfers counted against the week before, bank corrections, the
 * selected player, Optimise/Save/Reset and the squad analysis. Substitutions and the armband are
 * saved at once; transfers and bank edits wait for Save.
 */
import { useCallback, useMemo, useState } from "react";
import type { LineupOut, PlayerOption, Transfer } from "../../api/endpoints";
import { useTeamAnalysis } from "../../api/queries";
import { gradeCuts, gradeOf } from "../../lib/grade";
import {
  applyTransfer,
  cannotSwap,
  carryForward,
  type Draft,
  draftFromLineup,
  emptySlots,
  fillAt,
  lineupOf,
  type Lineup,
  lineupPoints,
  planStates,
  removeAt,
  sameRef,
  scorePercent,
  setCaptain,
  setVice,
  type SlotRef,
  slotAt,
  squadIds,
  swap,
} from "../../lib/plan";
import { squadErrors } from "../../lib/squad";
import { saveTeam, teamRequest, type SavedTeam } from "../../lib/teamStore";

export const fromBackend = (l: LineupOut): Lineup => ({
  starters: l.starters,
  bench: l.bench,
  captain: l.captain,
  vice: l.vice_captain,
});
export const signed = (n: number, digits = 1) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(digits)}`;

export interface PlanInputs {
  team: SavedTeam;
  players: readonly PlayerOption[];
  gameweeks: readonly number[];
  /** One draft per gameweek: each with its own squad (transfers), lineup and armband. */
  initials: readonly [Draft, ...Draft[]];
  /** Saved bank corrections per gameweek (£m). */
  initialAdjust: readonly number[];
  /** Which gameweek is shown (0 = the next one); kept by the parent so a save doesn't reset it. */
  gwIdx: number;
  setGwIdx: (i: number) => void;
  /** Start over from the saved team (after Reset). */
  onReset: () => void;
}

const sameSquad = (a: Draft, b: Draft) => {
  const x = squadIds(a).sort((m, n) => m - n);
  const y = squadIds(b).sort((m, n) => m - n);
  return x.length === y.length && x.every((v, i) => v === y[i]);
};

export function usePlan({ team, players, gameweeks, initials, initialAdjust, gwIdx, setGwIdx, onReset }: PlanInputs) {
  const [drafts, setDrafts] = useState<Draft[]>([...initials]);
  const [adjust, setAdjust] = useState<number[]>([...initialAdjust]);
  const [selected, setSelected] = useState<SlotRef | null>(null);
  const [picking, setPicking] = useState<SlotRef | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const draft = drafts[gwIdx] ?? initials[0];

  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const cutsByGw = useMemo(() => gameweeks.map((_, k) => gradeCuts(players.map((p) => p.expected_points[k] ?? 0))), [players, gameweeks]);
  const playerOf = useCallback((id: number) => byId.get(id), [byId]);
  const teamOf = useCallback((id: number) => byId.get(id)?.team ?? "", [byId]);
  const priceOf = (id: number) => byId.get(id)?.price ?? 0;
  const positionOf = (id: number) => byId.get(id)?.position ?? "MID";
  /** xPts grade (1 = top 2% ... 5 = bottom 10%) for a player in gameweek `k` (default: the one shown). */
  const gradeAt = (id: number, k = gwIdx) => {
    const cuts = cutsByGw[k];
    return cuts ? gradeOf(byId.get(id)?.expected_points[k] ?? 0, cuts) : null;
  };

  const squads = drafts.map(squadIds);
  const states = planStates(team.playerIds, team.bank, team.freeTransfers, squads, adjust, priceOf);
  const ids = squads[gwIdx] ?? [];
  const prevIds = gwIdx === 0 ? team.playerIds : (squads[gwIdx - 1] ?? []);
  const ts = states[gwIdx] ?? {
    made: 0,
    free: 0,
    freeLeft: 0,
    hits: 0,
    bank: 0,
    bankDelta: 0,
    adjust: 0,
  };
  const complete = emptySlots(draft) === 0;
  const errors = complete ? squadErrors(ids.flatMap((x) => byId.get(x) ?? [])) : [];
  const analysis = useTeamAnalysis(complete && errors.length === 0 ? teamRequest(ids, ts.bank, ts.freeLeft) : null);
  const data = analysis.data;
  const current = complete && data !== undefined && !analysis.isPlaceholderData && !analysis.isFetching;

  const points = lineupPoints(draft, (x) => byId.get(x)?.expected_points[gwIdx] ?? 0);
  const best = current ? data.lineups[gwIdx] : undefined;
  const optimum = best?.expected_points ?? null;
  // Only transfers (and bank edits) wait for Save; substitutions and the armband are saved at once.
  const changedGws = gameweeks.filter(
    (_, k) => (drafts[k] && initials[k] && !sameSquad(drafts[k], initials[k])) || (adjust[k] ?? 0) !== (initialAdjust[k] ?? 0),
  );
  const dirty = changedGws.length > 0;
  const lineup = lineupOf(draft);
  const lineups = drafts.map(lineupOf);
  const problemIn = (k: number): string | null => {
    const d = drafts[k];
    const st = states[k];
    if (!d || !st) return null;
    const empty = emptySlots(d);
    if (empty > 0) return `Buy ${empty === 1 ? "a player for the empty slot" : `players for the ${empty} empty slots`} first.`;
    if (st.bank < 0) return `Over budget by £${(-st.bank).toFixed(1)}m.`;
    return squadErrors(squadIds(d).flatMap((x) => byId.get(x) ?? []))[0] ?? null;
  };
  const problems = gameweeks.flatMap((g, k) => {
    const why = problemIn(k);
    return why ? [k === gwIdx ? why : `GW${g}: ${why}`] : [];
  });
  const saveProblem = problemIn(gwIdx) ?? problems[0] ?? null;

  /**
   * Save lineups right away: every gameweek whose squad is (again) the saved one takes its new
   * lineup; a gameweek with unsaved transfers keeps its saved lineup until Save.
   */
  const persistLineups = (ds: readonly Draft[]) => {
    const saved = gameweeks.map((_, k) => {
      const d = ds[k];
      const i = initials[k];
      return lineupOf(d && i && sameSquad(d, i) ? d : (i ?? initials[0]));
    });
    if (saved.some((l) => l === null)) return;
    const all = saved as Lineup[];
    const first = all[0];
    if (!first) return;
    // Nothing to write when every gameweek's lineup is already stored (e.g. a transfer alone).
    const stored = gameweeks.map((g, k) => team.plan?.lineups?.[String(g)] ?? lineupOf(initials[k] ?? initials[0]));
    if (JSON.stringify(stored) === JSON.stringify(all)) return;
    const base = team.plan ?? {
      playerIds: team.playerIds,
      transfers: 0,
      bankDelta: 0,
      bankAdjust: {},
    };
    saveTeam({
      ...team,
      plan: {
        ...base,
        lineup: first,
        lineups: Object.fromEntries(gameweeks.map((g, k) => [String(g), all[k] as Lineup])),
      },
    });
  };
  const edit = (next: Draft) => {
    const ds = carryForward(drafts, gwIdx, next, positionOf);
    setDrafts(ds);
    setMessage(null);
    // Every edit: a transfer undone puts the squad back, and its lineup must then be kept too.
    persistLineups(ds);
  };
  const goTo = (k: number) => {
    setGwIdx(Math.min(gameweeks.length - 1, Math.max(0, k)));
    setSelected(null);
    setPicking(null);
    setMessage(null);
  };
  const select = (r: SlotRef) => {
    setPicking(null);
    if (selected === null || sameRef(selected, r)) {
      setSelected(sameRef(selected, r) ? null : r);
      setMessage(null);
      return;
    }
    const why = cannotSwap(draft, selected, r);
    if (why === null) {
      edit(swap(draft, selected, r));
      setSelected(null);
    } else if (selected.part === "xi" && r.part === "xi") {
      setSelected(r);
      setMessage(null);
    } else setMessage(why);
  };
  const tryTransfer = (t: Transfer) => {
    edit(
      applyTransfer(
        draft,
        t.out.map((p) => p.id),
        t.in,
      ),
    );
    setSelected(null);
    setPicking(null);
  };
  const remove = (r: SlotRef) => {
    edit(removeAt(draft, r));
    setSelected(null);
    setPicking(r);
  };
  const add = (r: SlotRef) => {
    setSelected(null);
    setPicking(sameRef(picking, r) ? null : r);
  };
  const pick = (slot: SlotRef, id: number) => {
    edit(fillAt(draft, slot, id));
    setPicking(null);
  };
  /** The armband for starter `index` (C or V); a captain made vice swaps with the vice, and so on. */
  const makeCaptain = (index: number) => {
    edit(setCaptain(draft, index));
    setSelected(null);
  };
  const makeVice = (index: number) => {
    edit(setVice(draft, index));
    setSelected(null);
  };
  const cancel = () => {
    setSelected(null);
    setMessage(null);
  };
  const optimise = () => {
    if (!best) return;
    edit(draftFromLineup(fromBackend(best), positionOf));
    setSelected(null);
  };
  const canSave = dirty && saveProblem === null && !lineups.some((l) => l === null);
  const save = () => {
    const all = lineups.flatMap((l) => (l ? [l] : []));
    const first = all[0];
    const s0 = states[0];
    if (!first || !s0 || all.length !== gameweeks.length) return;
    saveTeam({
      ...team,
      plan: {
        playerIds: squads[0] ?? [],
        lineup: first,
        lineups: Object.fromEntries(gameweeks.map((g, k) => [String(g), all[k] as Lineup])),
        bankAdjust: Object.fromEntries(gameweeks.flatMap((g, k) => ((adjust[k] ?? 0) !== 0 ? [[String(g), adjust[k] ?? 0]] : []))),
        transfers: s0.made,
        bankDelta: Math.round((s0.bank - team.bank) * 10) / 10,
      },
    });
  };
  const canReset = dirty || Boolean(team.plan);
  const reset = () => {
    setSelected(null);
    setPicking(null);
    setMessage(null);
    if (team.plan) {
      saveTeam({ ...team, plan: null });
      onReset();
    } else {
      setDrafts([...initials]);
      setAdjust([...initialAdjust]);
    }
  };
  const setBank = (b: number) => {
    const next = [...adjust];
    next[gwIdx] = Math.round(((adjust[gwIdx] ?? 0) + b - ts.bank) * 10) / 10;
    setAdjust(next);
    setMessage(null);
  };

  const selSlot = selected ? slotAt(draft, selected) : undefined;
  const selName = selSlot && selSlot.id !== null ? (byId.get(selSlot.id)?.name ?? "") : "";
  const gw = gameweeks[gwIdx] ?? 0;
  const net = points - ts.hits;
  const allHits = states.reduce((a, st) => a + st.hits, 0);
  const gwPoints = drafts.map((d, k) => lineupPoints(d, (x) => byId.get(x)?.expected_points[k] ?? 0) - (states[k]?.hits ?? 0));
  const horizonMine = gwPoints.reduce((a, b) => a + b, 0);
  const perfect = data?.perfect_teams ?? [];
  const scores = gameweeks.map((_, k) => scorePercent(gwPoints[k] ?? 0, perfect[k]?.expected_points));
  const pickerSlot = picking && slotAt(draft, picking)?.id === null ? picking : null;

  return {
    team,
    players,
    gameweeks,
    gwIdx,
    gw,
    draft,
    drafts,
    states,
    ts,
    ids,
    prevIds,
    complete,
    analysis,
    data,
    current,
    points,
    net,
    optimum,
    dirty,
    changedGws,
    lineup,
    saveProblem,
    selected,
    selSlot,
    selName,
    message,
    pickerSlot,
    allHits,
    gwPoints,
    horizonMine,
    perfect,
    scores,
    playerOf,
    teamOf,
    gradeAt,
    swapHint: (r: SlotRef) => (selected ? cannotSwap(draft, selected, r) === null : null),
    goTo,
    select,
    tryTransfer,
    remove,
    add,
    pick,
    closePicker: () => {
      setPicking(null);
    },
    makeCaptain,
    makeVice,
    cancel,
    optimise,
    canSave,
    save,
    canReset,
    reset,
    setBank,
  };
}

export type Plan = ReturnType<typeof usePlan>;

/** One line under the big number: how far from the best XI this lineup is. */
export function bestXiNote(s: Plan): string {
  if (s.optimum !== null)
    return Math.abs(s.optimum - s.points) < 0.05 ? "Best possible XI" : `Best XI ${s.optimum.toFixed(1)} (${signed(s.optimum - s.points)})`;
  return s.complete ? "Checking the best XI…" : "Empty slots score 0";
}

/** A note for later gameweeks; none for the first. */
export function hint(s: Plan): string | null {
  return s.gwIdx === 0 ? null : `Changes here apply from GW${String(s.gw)} on. Less certain: form as of today.`;
}
