import { useId, useMemo, useState } from "react";
import type { PlayerOption } from "../../api/endpoints";
import { usePlayers } from "../../api/queries";
import { Shirt } from "../../components/Shirt";
import { Segmented } from "../../components/ui/Segmented";
import { cannotAdd, POSITION_ORDER, SQUAD_SHAPE, squadErrors } from "../../lib/squad";

interface Props {
  initial: readonly number[];
  onDone: (playerIds: number[]) => void;
  onCancel: () => void;
}

const norm = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
const POSITIONS = [{ value: "", label: "All" }, ...POSITION_ORDER.map((p): { value: string; label: string } => ({ value: p, label: p }))];

/** Pick 15 players by hand: search, add, remove, with the squad rules checked as you go. */
export function SquadBuilder({ initial, onDone, onCancel }: Props) {
  const id = useId();
  const players = usePlayers(true);
  const [picked, setPicked] = useState<number[]>([...initial]);
  const [search, setSearch] = useState("");
  const [position, setPosition] = useState("");

  const byId = useMemo(() => new Map((players.data?.players ?? []).map((p) => [p.id, p])), [players.data]);
  const squad = picked.flatMap((x) => byId.get(x) ?? []);
  const errors = squadErrors(squad);
  const cost = squad.reduce((a, p) => a + p.price, 0);
  const results = useMemo(() => {
    const q = norm(search.trim());
    return (players.data?.players ?? [])
      .filter((p) => (!position || p.position === position) && (!q || norm(`${p.full_name} ${p.name} ${p.team}`).includes(q)))
      .slice(0, 20);
  }, [players.data, search, position]);

  const add = (p: PlayerOption) => {
    if (cannotAdd(squad, p) === null) setPicked((s) => [...s, p.id]);
  };

  return (
    <section aria-labelledby={`${id}-h`}>
      <h3 id={`${id}-h`} className="text-[20px] font-semibold tracking-[-0.02em]">
        Pick your squad
      </h3>
      {players.isPending && <p className="mt-2 text-[14px] text-muted">Loading players…</p>}
      {players.error && (
        <p role="alert" className="mt-2 text-[14px] text-bad">
          Couldn't load players: {players.error.message}
        </p>
      )}
      <div className="mt-5 grid gap-8 md:grid-cols-2">
        <div className="min-w-0">
          <div className="flex flex-col gap-3">
            <label htmlFor={`${id}-q`} className="sr-only">
              Search players
            </label>
            <input
              id={`${id}-q`}
              className="ui-input"
              type="search"
              autoComplete="off"
              placeholder="Search by name or team, e.g. Saka"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
              }}
            />
            <Segmented label="Position" value={position} options={POSITIONS} onChange={setPosition} />
          </div>
          <ul aria-label="Search results" className="-mx-2 mt-3 max-h-[420px] overflow-y-auto">
            {results.map((p) => {
              const why = cannotAdd(squad, p);
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    disabled={why !== null}
                    title={why ?? undefined}
                    aria-label={`Add ${p.name}`}
                    className="ui-press flex w-full items-center gap-3 rounded-[12px] px-2 py-2.5 text-left transition-colors duration-300 hover:bg-surface-hover disabled:opacity-45 disabled:hover:bg-transparent"
                    onClick={() => {
                      add(p);
                    }}
                  >
                    <Shirt teamCode={p.team_code} isGoalkeeper={p.position === "GK"} size={28} className="shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold tracking-[-0.01em]">{p.name}</span>
                      <span className="block truncate text-[12px] text-muted">{why ?? `${p.team} · ${p.position} · £${p.price.toFixed(1)}m`}</span>
                    </span>
                    <span className="text-right">
                      <span className="ui-num block text-[15px] font-semibold">{p.expected_points_horizon_adjusted.toFixed(1)}</span>
                      <span className="ui-caption text-[11px]">xPts</span>
                    </span>
                  </button>
                </li>
              );
            })}
            {players.data && results.length === 0 && <li className="px-2 py-4 text-[14px] text-muted">No players match.</li>}
          </ul>
        </div>

        <div className="min-w-0">
          <p className="ui-caption" aria-live="polite">
            {squad.length}/15 picked · £{cost.toFixed(1)}m
          </p>
          <div className="mt-3 space-y-4">
            {POSITION_ORDER.map((pos) => {
              const inPos = squad.filter((p) => p.position === pos);
              return (
                <div key={pos}>
                  <p className="ui-caption mb-1.5">
                    {pos} {inPos.length}/{SQUAD_SHAPE[pos]}
                  </p>
                  <ul className="flex flex-wrap gap-1.5" aria-label={`Picked ${pos}`}>
                    {inPos.map((p) => (
                      <li key={p.id}>
                        <button
                          type="button"
                          className="ui-tag ui-press h-7 gap-1.5 pr-2.5 pl-1.5 text-[13px] hover:bg-surface-3"
                          aria-label={`Remove ${p.name}`}
                          onClick={() => {
                            setPicked((s) => s.filter((x) => x !== p.id));
                          }}
                        >
                          <Shirt teamCode={p.team_code} isGoalkeeper={p.position === "GK"} size={18} />
                          {p.name} <span className="text-muted">{p.team}</span> <span aria-hidden="true">×</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
          {errors.length > 0 && players.data && (
            <ul aria-label="Squad problems" className="mt-4 space-y-0.5 text-[13px] text-warn">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          <div className="mt-6 flex gap-2">
            <button
              type="button"
              className="ui-btn"
              disabled={errors.length > 0 || squad.length !== 15}
              onClick={() => {
                onDone(picked);
              }}
            >
              Analyse squad
            </button>
            <button type="button" className="ui-btn-2" onClick={onCancel}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
