/**
 * The My team page body: load a team by FPL ID or pick 15 by hand; once loaded, its name, rank,
 * bank and free transfers, then the planner.
 */
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import type { TeamAnalysis } from "../../api/endpoints";
import { queryKeys, useLoadTeam } from "../../api/queries";
import { SquadBuilder } from "./SquadBuilder";
import { TeamSettings } from "./TeamSettings";
import { rememberedTeamId, rememberTeamId, requestFor, saveTeam, useSavedTeam, type SavedTeam } from "../../lib/teamStore";
import { Planner } from "./Planner";
import { useProfile, useSaveFplTeamId } from "../auth/profile";

/**
 * autoLoad: no team is loaded, so load the one saved to the signed-in account (once), e.g. after
 * signing in on a new device or again after signing out.
 */
function LoadById({ onLoaded, autoLoad }: { onLoaded: (a: TeamAnalysis) => void; autoLoad: boolean }) {
  const id = useId();
  const load = useLoadTeam();
  const profile = useProfile();
  const saveTeamId = useSaveFplTeamId();
  const [teamId, setTeamId] = useState(rememberedTeamId);
  const [invalid, setInvalid] = useState(false);

  async function loadId(n: number) {
    rememberTeamId(String(n));
    try {
      const a = await load.mutateAsync(n);
      onLoaded(a);
      if (profile.data?.fpl_team_id !== n) saveTeamId.mutate(n); // no-op when signed out
    } catch {
      /* shown below from load.error */
    }
  }

  async function submit() {
    const n = Number(teamId.trim());
    if (!Number.isInteger(n) || n <= 0) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    await loadId(n);
  }

  const savedId = profile.data?.fpl_team_id ?? null;
  const triedAuto = useRef(false);
  const autoLoadSaved = useEffectEvent((n: number) => {
    setTeamId(String(n));
    void loadId(n);
  });
  useEffect(() => {
    if (!autoLoad || savedId === null || triedAuto.current) return;
    triedAuto.current = true;
    autoLoadSaved(savedId);
  }, [autoLoad, savedId]);

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <label htmlFor={`${id}-id`} className="ui-caption">
        FPL team ID
      </label>
      <div className="flex flex-wrap gap-3">
        <input
          id={`${id}-id`}
          className="ui-input ui-num w-48"
          inputMode="numeric"
          autoComplete="off"
          placeholder="e.g. 1234567"
          value={teamId}
          aria-invalid={invalid}
          aria-describedby={`${id}-help`}
          onChange={(e) => {
            setTeamId(e.target.value);
          }}
        />
        <button type="submit" className="ui-btn" disabled={load.isPending}>
          {load.isPending ? "Loading…" : "Load team"}
        </button>
      </div>
      <p id={`${id}-help`} className="max-w-[60ch] text-[13px] leading-[1.5] text-muted">
        The number in your Points page address: fantasy.premierleague.com/entry/
        <b className="text-ink-2">1234567</b>/event/… Public data only: ScoutIQ never asks for your FPL password.
      </p>
      {invalid && (
        <p role="alert" className="text-[14px] text-bad">
          A team ID is a whole number, like 1234567.
        </p>
      )}
      {load.error && !invalid && (
        <p role="alert" className="text-[14px] text-bad">
          Couldn't load the team: {load.error.message}
        </p>
      )}
    </form>
  );
}

/** The page: title row, load/build forms or the loaded team's facts, then the variant's planner. */
export function MyTeamPanel() {
  const team = useSavedTeam();
  const queryClient = useQueryClient();
  const [building, setBuilding] = useState(false);
  const [changing, setChanging] = useState(false);

  const onLoaded = (a: TeamAnalysis) => {
    const t: SavedTeam = {
      source: "fpl",
      playerIds: a.player_ids,
      bank: a.bank,
      freeTransfers: a.free_transfers,
      entry: a.entry ?? null,
      plan: null,
    };
    queryClient.setQueryData(queryKeys.team(requestFor(t)), a);
    saveTeam(t);
    setBuilding(false);
    setChanging(false);
  };
  const onBuilt = (ids: number[]) => {
    saveTeam({
      source: "manual",
      playerIds: ids,
      bank: team?.bank ?? 0,
      freeTransfers: team?.freeTransfers ?? 1,
      entry: null,
      plan: null,
    });
    setBuilding(false);
    setChanging(false);
  };
  const entry = team?.entry;

  return (
    <div className="pt-1 sm:pt-3">
      <section aria-labelledby="team-h">
        <div className="ui-section-head flex-wrap">
          <div className="min-w-0">
            <h2 id="team-h" className="ui-h2">
              {team && !building ? (entry?.team_name ?? "My team") : "My team"}
            </h2>
            {team && !building && (
              <p className="mt-1 text-[14px] text-muted">
                {entry ? (
                  <>
                    Squad at the GW{entry.picks_gameweek} deadline
                    {entry.overall_rank ? ` · overall rank ${entry.overall_rank.toLocaleString()}` : ""}
                  </>
                ) : (
                  "Squad picked by hand"
                )}
              </p>
            )}
          </div>
          {team && !building && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="ui-btn-2 min-h-9 px-4 text-[13px]"
                aria-expanded={changing}
                onClick={() => {
                  setChanging((c) => !c);
                }}
              >
                {changing ? "Keep this team" : "Change team"}
              </button>
              <button
                type="button"
                aria-label="Forget this team"
                className="ui-press rounded-full px-3 py-2 text-[13px] font-medium text-muted hover:text-ink"
                onClick={() => {
                  saveTeam(null);
                  setChanging(false);
                }}
              >
                Forget
              </button>
            </div>
          )}
        </div>

        {building ? (
          <div className="ui-card mt-6 p-6 sm:p-8">
            <SquadBuilder
              initial={team?.playerIds ?? []}
              onDone={onBuilt}
              onCancel={() => {
                setBuilding(false);
              }}
            />
          </div>
        ) : (
          (!team || changing) && (
            <div className={`mt-6 grid gap-6 ${team ? "" : "py-6"} sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end`}>
              <LoadById onLoaded={onLoaded} autoLoad={!team} />
              <p className="text-[14px]">
                <span className="text-muted">No team ID?</span>{" "}
                <button
                  type="button"
                  className="font-medium text-accent hover:text-accent-strong"
                  onClick={() => {
                    setBuilding(true);
                  }}
                >
                  {team ? "Edit the squad by hand" : "Pick your 15 players by hand"}
                </button>
              </p>
            </div>
          )
        )}
        {team && !building && (
          <div className="mt-5">
            <TeamSettings key={`${team.source}-${team.playerIds.join(",")}`} team={team} />
          </div>
        )}
      </section>
      {team && !building && (
        <div className="mt-8">
          <Planner team={team} />
        </div>
      )}
    </div>
  );
}
