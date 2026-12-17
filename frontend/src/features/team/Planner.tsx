/**
 * The My team planner: the pitch on the left, beside it a sticky panel with the shown gameweek's
 * points, each gameweek's share of the perfect team, transfers, bank and Save/Optimise/Reset.
 * Transfer suggestions, the weakest players and the squad's xPts per gameweek follow below.
 */
import { useState } from "react";
import { usePlayers, useTeamAnalysis } from "../../api/queries";
import { type Draft, draftFromLineup, type Lineup } from "../../lib/plan";
import { currentSquad, teamRequest, type SavedTeam } from "../../lib/teamStore";
import { SectionHead } from "../../components/ui/SectionHead";
import { BuyList } from "./BuyList";
import { Pitch } from "./Pitch";
import { Actions, AnalysisError, GwStepper, Notes, SelectionBar, SquadGrid, StatTiles, TransferList, Weakest } from "./parts";
import { bestXiNote, hint, usePlan, type Plan, type PlanInputs, fromBackend } from "./usePlan";

function ScoreBars({ s }: { s: Plan }) {
  return (
    <ol aria-label="Score per gameweek" className="flex flex-col gap-1">
      {s.gameweeks.map((g, k) => {
        const score = s.scores[k] ?? null;
        const here = k === s.gwIdx;
        return (
          <li key={g}>
            <button
              type="button"
              aria-current={here ? "true" : undefined}
              aria-label={`GW${String(g)}${score === null ? "" : `, score ${String(score)}%`}`}
              className={`ui-press grid w-full grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-3 rounded-[12px] px-2.5 py-2 text-left transition-colors duration-300 ${here ? "bg-accent-soft" : "hover:bg-surface-hover"}`}
              onClick={() => {
                s.goTo(k);
              }}
            >
              <span className={`text-[13px] font-medium ${here ? "text-accent" : "text-muted"}`}>GW{g}</span>
              <span className="h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
                <span
                  className={`block h-full rounded-full ${here ? "bg-accent" : "bg-ink-2"}`}
                  style={{
                    width: `${String(Math.min(100, Math.max(0, score ?? 0)))}%`,
                  }}
                />
              </span>
              <span className="ui-num text-right text-[14px] font-semibold">{score === null ? "–" : `${String(score)}%`}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function Panel({ s }: { s: Plan }) {
  const perfect = s.perfect[s.gwIdx]?.expected_points;
  return (
    <div className="ui-card p-6 sm:p-7">
      <p className="ui-caption">Predicted GW{s.gw} points</p>
      <div className="mt-2 flex items-end justify-between gap-4">
        <span className="ui-xpts text-[64px] text-accent" data-testid="predicted-points">
          {s.net.toFixed(1)}
        </span>
        <span className="pb-2 text-right">
          <span className="ui-num block text-[24px] font-semibold text-ink-2">{s.horizonMine.toFixed(1)}</span>
          <span className="ui-caption">Next {s.gameweeks.length} GWs</span>
        </span>
      </div>
      <p className="ui-num mt-2 text-[13px] text-ink-2">
        {s.ts.hits > 0 ? `${s.points.toFixed(1)} − ${String(s.ts.hits)} hit · ` : ""}
        {bestXiNote(s)}
      </p>

      <div className="mt-6 border-t border-divider pt-5">
        <div className="mb-2 flex items-baseline justify-between">
          <p className="ui-caption">Share of the perfect team</p>
          {perfect !== undefined && <p className="ui-num text-[12px] text-muted">perfect {perfect.toFixed(1)}</p>}
        </div>
        <ScoreBars s={s} />
        <p className="mt-2 text-[12px] leading-[1.5] text-muted">
          Your lineup's points ÷ the best 15 of all players under FPL rules
          {s.data ? ` (£${s.data.perfect_budget.toFixed(1)}m, 3 per club)` : ""}, picked for that gameweek alone.
        </p>
      </div>

      <StatTiles s={s} className="mt-6 grid grid-cols-2 gap-2" />
      <Actions s={s} className="mt-6" />
    </div>
  );
}

function PlannerBody(props: PlanInputs) {
  const s = usePlan(props);
  return (
    <div>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section aria-labelledby="xi-h" className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <GwStepper s={s} title={(gw) => `Your team · GW${String(gw)}`} className="-ml-2" />
            <p className="text-[13px] text-muted">{hint(s)}</p>
          </div>
          <SelectionBar s={s} />
          <BuyList s={s} />
          <Pitch s={s} />
          <AnalysisError s={s} />
        </section>
        <aside aria-label="Gameweek summary" className="lg:sticky lg:top-6">
          <Panel s={s} />
        </aside>
      </div>

      {s.data && (
        <div className={`mt-16 space-y-16 transition-opacity duration-300 ${s.current ? "" : "opacity-60"}`}>
          {!s.complete && <p className="text-[14px] text-muted">Fill the empty slot to update the suggestions below.</p>}
          <div className="grid items-start gap-16 lg:grid-cols-[minmax(0,1fr)_320px]">
            <section aria-labelledby="tr-h" className="min-w-0">
              <SectionHead id="tr-h" title="Transfer suggestions" />
              <div className="mt-4">
                <TransferList s={s} />
              </div>
            </section>
            <section aria-labelledby="weak-h">
              <SectionHead id="weak-h" title="Weakest" />
              <div className="mt-2">
                <Weakest s={s} />
              </div>
            </section>
          </div>
          <section aria-labelledby="sq-h">
            <SectionHead id="sq-h" title="Squad" count={`Next ${String(s.data.gameweeks.length)} gameweeks`} />
            <div className="mt-4">
              <SquadGrid s={s} />
            </div>
          </section>
          <Notes s={s} />
        </div>
      )}
    </div>
  );
}

/** Load what the planner needs, build each gameweek's starting draft, then show the planner. */
export function Planner({ team }: { team: SavedTeam }) {
  const players = usePlayers(true);
  const [gwIdx, setGwIdx] = useState(0);
  const [resets, setResets] = useState(0);
  const saved = currentSquad(team);
  const original = useTeamAnalysis(team.plan ? null : teamRequest(saved.playerIds, saved.bank, saved.freeTransfers));

  if (players.error)
    return (
      <p role="alert" className="text-bad">
        Couldn't load players: {players.error.message}
      </p>
    );
  if (!team.plan && original.error)
    return (
      <p role="alert" className="text-bad">
        Couldn't analyse the squad: {original.error.message}{" "}
        <button type="button" className="ui-btn-2 ml-2" onClick={() => void original.refetch()}>
          Retry
        </button>
      </p>
    );
  const first = team.plan?.lineup ?? (original.data ? fromBackend(original.data.lineup) : null);
  if (!players.data || !first) return <p className="py-16 text-center text-muted">Analysing your squad…</p>;

  const gameweeks = players.data.gameweeks;
  const perGw: Lineup[] = [];
  gameweeks.forEach((g, k) => {
    const s = team.plan?.lineups?.[String(g)];
    const best = team.plan ? undefined : original.data?.lineups.find((l) => l.gameweek === g);
    perGw.push(s ?? (best ? fromBackend(best) : (perGw[k - 1] ?? first)));
  });
  const pos = new Map(players.data.players.map((p) => [p.id, p.position]));
  const toDraft = (l: Lineup) => draftFromLineup(l, (id) => pos.get(id) ?? "MID");
  const initials: [Draft, ...Draft[]] = [toDraft(perGw[0] ?? first), ...perGw.slice(1).map(toDraft)];
  const initialAdjust = gameweeks.map((g) => team.plan?.bankAdjust?.[String(g)] ?? 0);
  // Start the planner over only when the saved squads or bank change (or after Reset), not when a
  // substitution is saved: that would throw away transfers still being planned in other gameweeks.
  const squadKey = perGw.map((l) => [...l.starters, ...l.bench].sort((a, b) => a - b).join(","));
  const key = JSON.stringify([team.playerIds, squadKey, team.plan?.bankAdjust ?? {}, resets]);
  return (
    <PlannerBody
      key={key}
      team={team}
      players={players.data.players}
      gameweeks={gameweeks}
      initials={initials}
      initialAdjust={initialAdjust}
      gwIdx={Math.min(gwIdx, Math.max(0, gameweeks.length - 1))}
      setGwIdx={setGwIdx}
      onReset={() => {
        setResets((n) => n + 1);
      }}
    />
  );
}
