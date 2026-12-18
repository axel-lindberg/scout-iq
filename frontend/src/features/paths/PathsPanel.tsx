/**
 * The Paths page body: the tree of plans on top, the selected gameweek's team below (the same pitch
 * as My team: swap, armband, sell and buy) beside its points, transfers and the tree actions.
 */
import { Link } from "react-router";
import { usePlayers, useTeamAnalysis } from "../../api/queries";
import { draftFromLineup } from "../../lib/plan";
import { requestFor, useSavedTeam } from "../../lib/teamStore";
import { BuyList } from "../team/BuyList";
import { SelectionBar } from "../team/parts";
import { Pitch } from "../team/Pitch";
import { fromBackend } from "../team/usePlan";
import { PathGraph } from "./PathGraph";
import { type PathInputs, type PathsModel, usePathTree } from "./usePathTree";

function Tiles({ s }: { s: PathsModel }) {
  const st = s.selStats?.state;
  if (!st) return null;
  const tile = "rounded-media bg-surface-2 px-4 py-3";
  return (
    <dl className="grid grid-cols-2 gap-2">
      <div className={tile}>
        <dt className="ui-caption">Transfers</dt>
        <dd className="ui-num mt-1 text-[20px] font-semibold">{st.made}</dd>
      </div>
      <div className={tile}>
        <dt className="ui-caption">Free left</dt>
        <dd className="ui-num mt-1 text-[20px] font-semibold">
          {st.freeLeft} <span className="text-[13px] font-medium text-muted">of {st.free}</span>
        </dd>
      </div>
      <div className={`${tile} ${st.hits > 0 ? "bg-bad-soft" : ""}`}>
        <dt className="ui-caption">Hits</dt>
        <dd className={`ui-num mt-1 text-[20px] font-semibold ${st.hits > 0 ? "text-bad" : ""}`}>{st.hits > 0 ? `−${String(st.hits)}` : "0"}</dd>
      </div>
      <div className={`${tile} ${st.bank < 0 ? "bg-bad-soft" : ""}`}>
        <dt className="ui-caption">Bank</dt>
        <dd className={`ui-num mt-1 text-[20px] font-semibold ${st.bank < 0 ? "text-bad" : ""}`}>£{st.bank.toFixed(1)}m</dd>
      </div>
    </dl>
  );
}

function NodePanel({ s }: { s: PathsModel }) {
  const st = s.selStats;
  const v = s.view;
  if (!s.sel || !st || !v) return null;
  const leaf = s.isLeaf(s.sel.id);
  const next = s.gameweeks[st.gwIdx + 1];
  const lineupPts = st.points + st.state.hits;
  const bestNote = !s.manual
    ? "Best XI, picked automatically"
    : s.bestPoints !== null && s.bestPoints - lineupPts >= 0.05
      ? `Your own lineup · best XI ${s.bestPoints.toFixed(1)}`
      : "Your own lineup";
  const last = s.gameweeks.at(-1) ?? 0;
  return (
    <div className="ui-card p-6 sm:p-7">
      <p className="ui-caption">GW{v.gw} points</p>
      <div className="mt-2 flex items-end justify-between gap-4">
        <span className="ui-xpts text-[56px] text-accent" data-testid="node-points">
          {st.points.toFixed(1)}
        </span>
        <span className="pb-2 text-right">
          <span className="ui-num block text-[24px] font-semibold text-ink-2">{st.total.toFixed(1)}</span>
          <span className="ui-caption">
            {st.gwIdx === 0 ? `GW${String(v.gw)}` : `GW${String(s.gameweeks[0] ?? 0)}–${String(v.gw)}`} total
          </span>
        </span>
      </div>
      <p className="ui-num mt-2 min-h-[1.25rem] text-[13px] text-ink-2">
        {st.state.hits > 0 ? `${lineupPts.toFixed(1)} − ${String(st.state.hits)} hit` : ""}
        {st.state.hits > 0 && bestNote ? " · " : ""}
        {bestNote}
      </p>
      {s.problem && (
        <p role="status" className="mt-2 text-[13px] font-medium text-warn">
          {s.problem}
        </p>
      )}
      <div className="mt-5">
        <Tiles s={s} />
      </div>
      <div className="mt-6 flex flex-wrap gap-2">
        {s.manual && (
          <button
            type="button"
            className="ui-btn-2"
            title={`Best XI, bench order and captain for these 15 players in GW${String(v.gw)}, kept up to date with transfers`}
            onClick={s.optimise}
          >
            Use best XI
          </button>
        )}
        {next !== undefined && (
          <button
            type="button"
            className="ui-btn-2"
            title={leaf ? undefined : `A new path from here to GW${String(last)}: other choices from GW${String(next)} on`}
            onClick={() => {
              s.addAfter(s.selectedId);
            }}
          >
            {leaf ? `Add GW${String(next)}${next === last ? "" : `–${String(last)}`}` : "Branch from here"}
          </button>
        )}
        <button
          type="button"
          className="ui-btn-2"
          title={`A copy of this card and what follows it: another option from GW${String(v.gw)} on`}
          onClick={() => {
            s.duplicateNode(s.selectedId);
          }}
        >
          Duplicate
        </button>
        <button
          type="button"
          className="ui-press rounded-full px-3 py-2 text-[14px] font-medium text-muted hover:text-bad"
          onClick={() => {
            s.deleteNode(s.selectedId);
          }}
        >
          Delete{leaf ? "" : " with what follows"}
        </button>
      </div>
    </div>
  );
}

function RootPanel({ s }: { s: PathsModel }) {
  const first = s.gameweeks[0] ?? 0;
  return (
    <div className="ui-card flex flex-wrap items-center justify-between gap-4 p-6 sm:p-7">
      <div>
        <p className="text-[17px] font-semibold tracking-[-0.01em]">Your squad before GW{first}</p>
        <p className="mt-1 max-w-[60ch] text-[14px] text-muted">
          The start of every path, with no changes. Add a path to plan GW{first} to GW{s.gameweeks.at(-1) ?? first}; add more to
          compare different choices side by side.
        </p>
      </div>
      <button
        type="button"
        className="ui-btn"
        onClick={() => {
          s.addAfter(s.selectedId);
        }}
      >
        New path
      </button>
    </div>
  );
}

function PathsBody(props: PathInputs) {
  const s = usePathTree(props);
  return (
    <div className="space-y-8">
      <div className="ui-section-head">
        <div className="min-w-0 flex-1">
          <h2 className="ui-h2">Paths</h2>
          <p className="mt-1 text-[14px] text-muted">
            Plan different transfers week by week and compare where each path ends up. Each card plays its best XI; click one to
            make transfers or set your own lineup.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2" aria-live="polite">
          {s.undo && (
            <button type="button" className="ui-btn-2 min-h-9 px-4 text-[13px]" onClick={s.undo}>
              Undo
            </button>
          )}
          <button type="button" className="ui-press rounded-full px-3 py-2 text-[13px] font-medium text-muted hover:text-ink" onClick={s.startOver}>
            Start over
          </button>
        </div>
      </div>

      <PathGraph s={s} />

      {s.view ? (
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
          <section aria-label={`Team for GW${String(s.view.gw)}`} className="min-w-0 space-y-4">
            <SelectionBar s={s.view} />
            <BuyList s={s.view} />
            <Pitch s={s.view} />
          </section>
          <aside aria-label="Gameweek summary" className="lg:sticky lg:top-6">
            <NodePanel s={s} />
          </aside>
        </div>
      ) : (
        <RootPanel s={s} />
      )}
    </div>
  );
}

/** Load the players and the squad's lineup, then the tree. */
export function PathsPanel() {
  const team = useSavedTeam();
  const players = usePlayers(Boolean(team));
  const original = useTeamAnalysis(team ? requestFor(team) : null);

  if (!team)
    return (
      <div className="py-16 text-center">
        <h2 className="ui-h2">Paths</h2>
        <p className="mt-3 text-muted">
          Load your team first on{" "}
          <Link to="/my-team" className="font-medium text-accent hover:text-accent-strong">
            My team
          </Link>
          , then plan and compare transfer paths here.
        </p>
      </div>
    );
  if (players.error)
    return (
      <p role="alert" className="text-bad">
        Couldn't load players: {players.error.message}
      </p>
    );
  if (original.error)
    return (
      <p role="alert" className="text-bad">
        Couldn't analyse the squad: {original.error.message}
      </p>
    );
  if (!players.data || !original.data) return <p className="py-16 text-center text-muted">Analysing your squad…</p>;
  const pos = new Map(players.data.players.map((p) => [p.id, p.position]));
  const rootDraft = draftFromLineup(fromBackend(original.data.lineup), (id) => pos.get(id) ?? "MID");
  return (
    <PathsBody
      // A new squad or new gameweeks (one finished while the page was open) loads or starts the
      // tree for them; otherwise the old tree would be saved under the new first gameweek.
      key={`${[...team.playerIds].sort((a, b) => a - b).join(",")}|${players.data.gameweeks.join(",")}`}
      team={team}
      players={players.data.players}
      gameweeks={players.data.gameweeks}
      rootDraft={rootDraft}
    />
  );
}
