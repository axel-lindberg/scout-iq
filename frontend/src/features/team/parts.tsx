/** Pieces of the My team planner, all driven by one `Plan` (see usePlan). */
import { useId, useState } from "react";
import type { SquadPlayer, Transfer } from "../../api/endpoints";
import { AvailabilityBadge } from "../../components/AvailabilityBadge";
import { Shirt } from "../../components/Shirt";
import { Tag } from "../../components/ui/Tag";
import { LEVEL_FILL } from "../../lib/difficulty";
import { gradeCuts, gradeOf } from "../../lib/grade";
import type { DraftView } from "./useDraftEditor";
import { signed, type Plan } from "./usePlan";

/** ‹ GW16 › with the previous/next buttons. */
export function GwStepper({
  s,
  title = (gw) => `GW${String(gw)}`,
  className = "",
}: {
  s: Plan;
  title?: (gw: number) => string;
  className?: string;
}) {
  return (
    <div className={`flex items-center gap-1 ${className}`} role="group" aria-label="Gameweek">
      <button
        type="button"
        className="ui-press grid size-9 place-items-center rounded-full text-[20px] text-ink-2 transition-colors duration-300 hover:bg-surface-hover hover:text-ink disabled:opacity-30"
        aria-label="Previous gameweek"
        disabled={s.gwIdx === 0}
        onClick={() => {
          s.goTo(s.gwIdx - 1);
        }}
      >
        <span aria-hidden="true">‹</span>
      </button>
      <h3 id="xi-h" className="min-w-[7.5rem] text-center text-[20px] font-semibold tracking-[-0.02em] tabular-nums" aria-live="polite">
        {title(s.gw)}
      </h3>
      <button
        type="button"
        className="ui-press grid size-9 place-items-center rounded-full text-[20px] text-ink-2 transition-colors duration-300 hover:bg-surface-hover hover:text-ink disabled:opacity-30"
        aria-label="Next gameweek"
        disabled={s.gwIdx >= s.gameweeks.length - 1}
        onClick={() => {
          s.goTo(s.gwIdx + 1);
        }}
      >
        <span aria-hidden="true">›</span>
      </button>
    </div>
  );
}

/** The bank for the shown gameweek, editable: a correction carried into later weeks. */
export function BankInput({ s, className = "" }: { s: Plan; className?: string }) {
  const id = useId();
  const bank = s.ts.bank;
  const [text, setText] = useState(bank.toFixed(1));
  const commit = () => {
    const v = Number(text);
    if (text.trim() === "" || !Number.isFinite(v)) setText(bank.toFixed(1));
    else if (Math.abs(v - bank) >= 0.05) s.setBank(Math.round(v * 10) / 10);
  };
  return (
    <div className={className}>
      <label htmlFor={id} className="ui-caption block">
        Bank{s.ts.adjust !== 0 ? " (edited)" : ""}
      </label>
      <span className={`ui-num mt-1 flex items-center text-[20px] font-semibold ${bank < 0 ? "text-bad" : ""}`}>
        £
        <input
          id={id}
          aria-label={`Bank in GW${String(s.gw)}, £m`}
          title="Type what FPL shows if selling prices differ"
          className="w-[3.6ch] [appearance:textfield] rounded-[6px] border border-transparent bg-transparent px-0.5 transition-colors duration-300 hover:border-border-btn focus:border-accent [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          type="number"
          inputMode="decimal"
          step={0.1}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
          }}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
          }}
        />
        m
        {s.ts.adjust !== 0 && (
          <button
            type="button"
            className="ml-2 text-[12px] font-medium text-muted hover:text-ink"
            aria-label={`Undo the bank edit in GW${String(s.gw)}`}
            onClick={() => {
              s.setBank(Math.round((bank - s.ts.adjust) * 10) / 10);
            }}
          >
            Undo
          </button>
        )}
      </span>
    </div>
  );
}

/** Transfers, free transfers left, hits and the (editable) bank for the shown gameweek. */
export function StatTiles({ s, className = "grid grid-cols-2 gap-2" }: { s: Plan; className?: string }) {
  const { ts } = s;
  const tile = "rounded-media bg-surface-2 px-4 py-3";
  return (
    <div className={className}>
      <dl className="contents" aria-label={`Transfers for GW${String(s.gw)}`}>
        <div className={tile}>
          <dt className="ui-caption">Transfers</dt>
          <dd className="ui-num mt-1 text-[20px] font-semibold">{ts.made}</dd>
        </div>
        <div className={tile}>
          <dt className="ui-caption">Free left</dt>
          <dd className="ui-num mt-1 text-[20px] font-semibold">
            {ts.freeLeft} <span className="text-[13px] font-medium text-muted">of {ts.free}</span>
          </dd>
        </div>
        <div className={`${tile} ${ts.hits > 0 ? "bg-bad-soft" : ""}`}>
          <dt className="ui-caption">Hits</dt>
          <dd className={`ui-num mt-1 text-[20px] font-semibold ${ts.hits > 0 ? "text-bad" : ""}`}>
            {ts.hits > 0 ? `−${String(ts.hits)}` : "0"}
          </dd>
        </div>
      </dl>
      <BankInput key={`${String(s.gwIdx)}:${ts.bank.toFixed(1)}`} s={s} className={`${tile} ${ts.bank < 0 ? "bg-bad-soft" : ""}`} />
    </div>
  );
}

/** Optimise, Save, Reset and what's unsaved. */
export function Actions({ s, className = "" }: { s: Plan; className?: string }) {
  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="ui-btn" disabled={!s.canSave} onClick={s.save}>
          Save
        </button>
        <button
          type="button"
          className="ui-btn-2"
          disabled={!s.current}
          title={s.current ? `Best XI, bench order and captain for these 15 players in GW${String(s.gw)} only` : undefined}
          onClick={s.optimise}
        >
          Optimise
        </button>
        <button
          type="button"
          className="ui-press rounded-full px-3 py-2 text-[14px] font-medium text-muted hover:text-ink disabled:opacity-40"
          disabled={!s.canReset}
          title="Back to the squad as loaded, with all free transfers"
          onClick={s.reset}
        >
          Reset
        </button>
      </div>
      <p className="mt-2 min-h-[1.25rem] text-[13px]" aria-live="polite">
        {s.dirty ? (
          <span className="font-medium text-warn">
            Unsaved changes
            {s.changedGws.length > 0 ? ` in ${s.changedGws.map((g) => `GW${String(g)}`).join(", ")}` : ""}
            {s.saveProblem ? ` · ${s.saveProblem}` : ""}
          </span>
        ) : s.team.plan ? (
          <span className="text-muted">
            Saved
            {s.team.plan.transfers ? `, ${String(s.team.plan.transfers)} transfer${s.team.plan.transfers > 1 ? "s" : ""} made` : ""}
          </span>
        ) : null}
      </p>
    </div>
  );
}

/** What to do with the selected player (swap partners light up on the pitch); why a swap isn't allowed. */
export function SelectionBar({ s }: { s: DraftView }) {
  const { selected, selSlot } = s;
  if (!selected || !selSlot) return null;
  return (
    <div
      className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-media bg-accent-soft px-4 py-2.5 text-[14px]"
      role="group"
      aria-label="Selected player"
    >
      <span className="min-w-0 flex-1">
        <span className="font-semibold">{s.selName}</span>{" "}
        <span className="text-ink-2">{selected.part === "xi" ? "· pick a bench player to bring on" : "· pick a player to swap with"}</span>
      </span>
      <button
        type="button"
        className="ui-press rounded-full px-3 py-1 text-[13px] font-medium text-ink-2 hover:text-ink"
        onClick={s.cancel}
      >
        Cancel
      </button>
      {s.message && (
        <p role="alert" className="w-full text-[13px] text-bad">
          {s.message}
        </p>
      )}
    </div>
  );
}

function Side({ players, s, verb }: { players: Transfer["out"]; s: Plan; verb: "Sell" | "Buy" }) {
  return (
    <span className="flex min-w-0 flex-col gap-1.5">
      <span className={`ui-caption ${verb === "Buy" ? "text-accent" : ""}`}>{verb}</span>
      {players.map((p) => (
        <span key={p.id} className="flex min-w-0 items-center gap-2.5">
          <Shirt teamCode={p.team_code ?? s.playerOf(p.id)?.team_code} isGoalkeeper={p.position === "GK"} size={28} className="shrink-0" />
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-semibold tracking-[-0.01em]">{p.name}</span>
            <span className="block text-[12px] text-muted">
              {p.team} · £{p.price.toFixed(1)}m
            </span>
          </span>
        </span>
      ))}
    </span>
  );
}

function Move({ t, s }: { t: Transfer; s: Plan }) {
  const label = `Sell ${t.out.map((p) => p.name).join(" and ")}, buy ${t.in.map((p) => p.name).join(" and ")}`;
  const gws = s.data?.gameweeks ?? s.gameweeks;
  return (
    <li
      aria-label={label}
      className="grid grid-cols-2 gap-3 border-b border-divider py-4 last:border-0 sm:grid-cols-[minmax(0,13rem)_1.5rem_minmax(0,13rem)_minmax(0,1fr)] sm:items-center sm:gap-4"
    >
      <Side players={t.out} s={s} verb="Sell" />
      <span className="hidden text-[18px] text-muted sm:block" aria-hidden="true">
        →
      </span>
      <Side players={t.in} s={s} verb="Buy" />
      <span className="col-span-2 flex items-center justify-between gap-4 sm:col-span-1 sm:justify-end">
        <span className="text-right">
          <span className={`ui-xpts block text-[26px] ${t.net_gain > 0 ? "text-accent" : "text-ink-2"}`}>{signed(t.net_gain)}</span>
          <span className="ui-caption">net pts</span>
        </span>
        {s.complete && (
          <button
            type="button"
            className="ui-btn-2 min-h-9 px-4 text-[13px]"
            aria-label={`Try: ${label}`}
            onClick={() => {
              s.tryTransfer(t);
            }}
          >
            Try it
          </button>
        )}
      </span>
      <span className="col-span-2 flex flex-wrap gap-1 sm:col-span-4" aria-label="Gain per gameweek">
        {t.gain_per_gameweek.map((g, i) => (
          <Tag key={gws[i]}>
            GW{gws[i]} {signed(g)}
          </Tag>
        ))}
        {t.hits > 0 && <span className="ui-tag bg-bad-soft text-bad">hit −{t.hits}</span>}
        <span className="ui-caption self-center px-1 font-normal">bank after £{t.bank_after.toFixed(1)}m</span>
      </span>
    </li>
  );
}

/** Best single transfers and pairs, by net expected points over the horizon. */
export function TransferList({ s, singles = 5, pairs = 3 }: { s: Plan; singles?: number; pairs?: number }) {
  const data = s.data;
  if (!data) return null;
  const best = data.transfers[0];
  const gws = data.gameweeks;
  return (
    <div className="space-y-6">
      {s.gwIdx > 0 && (
        <p className="text-[13px] text-muted">
          For your GW{s.gw} squad, as further transfers that week; gains still count all {gws.length} gameweeks from GW{gws[0]}.
        </p>
      )}
      {best && best.net_gain <= 0 && (
        <p className="rounded-media bg-warn-soft px-4 py-3 text-[14px]">
          No single transfer gains points after hits. Consider saving the free transfer.
        </p>
      )}
      <section aria-labelledby="singles-h">
        <h4 id="singles-h" className="ui-caption">
          Best single transfers
        </h4>
        {data.transfers.length === 0 ? (
          <p className="py-4 text-[14px] text-muted">No legal transfer within your budget.</p>
        ) : (
          <ol>
            {data.transfers.slice(0, singles).map((t) => (
              <Move key={`${String(t.out[0]?.id ?? 0)}-${String(t.in[0]?.id ?? 0)}`} t={t} s={s} />
            ))}
          </ol>
        )}
      </section>
      {data.transfer_pairs.length > 0 && pairs > 0 && (
        <section aria-labelledby="pairs-h">
          <h4 id="pairs-h" className="ui-caption">
            Two transfers together
          </h4>
          <ol>
            {data.transfer_pairs.slice(0, pairs).map((t) => (
              <Move key={[...t.out, ...t.in].map((p) => p.id).join("-")} t={t} s={s} />
            ))}
          </ol>
        </section>
      )}
      <p className="ui-caption leading-[1.6] font-normal">
        Gain = how many more expected points your best XI (with captain) scores over GW{gws[0]}–GW{gws.at(-1)}, minus 4 for each transfer
        beyond your free ones. Only legal moves: same position, within bank + selling price, at most 3 per club.
      </p>
    </div>
  );
}

/** The squad's weakest players: injured, doubtful or low on xPts. */
export function Weakest({ s }: { s: Plan }) {
  const data = s.data;
  if (!data) return null;
  return (
    <ul>
      {data.weakest.slice(0, 5).map((w) => {
        const p = s.playerOf(w.id);
        return (
          <li key={w.id} className="flex items-center gap-3 border-b border-divider py-3 last:border-0">
            <Shirt teamCode={p?.team_code} isGoalkeeper={p?.position === "GK"} size={28} className="shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold tracking-[-0.01em]">{w.name}</span>
              <span className={`text-[13px] ${w.reason === "low expected points" ? "text-muted" : "text-bad"}`}>{w.reason}</span>
            </span>
            <span className="text-right">
              <span className="ui-num block text-[17px] font-semibold">{w.expected_points_horizon_adjusted.toFixed(1)}</span>
              <span className="ui-caption">{data.gameweeks.length} GWs</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Every squad player's xPts per gameweek, cells coloured by grade; your XI first, then the bench. */
export function SquadGrid({ s }: { s: Plan }) {
  const data = s.data;
  if (!data) return null;
  const { gameweeks } = data;
  const lineup = s.current ? s.lineup : null;
  const byId = new Map(data.squad.map((p) => [p.id, p]));
  const starters = lineup ? lineup.starters.flatMap((id) => byId.get(id) ?? []) : data.squad.filter((p) => p.in_xi);
  const bench = lineup ? lineup.bench.flatMap((id) => byId.get(id) ?? []) : data.squad.filter((p) => !p.in_xi);
  const order = ["GK", "DEF", "MID", "FWD"];
  starters.sort((a, b) => order.indexOf(a.position) - order.indexOf(b.position));
  const cuts = gameweeks.map((_, k) => gradeCuts(s.players.map((p) => p.expected_points[k] ?? 0)));
  const row = (p: SquadPlayer) => {
    const captain = lineup ? lineup.captain === p.id : p.is_captain;
    const vice = lineup ? lineup.vice === p.id : p.is_vice_captain;
    return (
      <tr key={p.id}>
        <th scope="row" className="text-left font-normal">
          <span className="flex items-center gap-2.5">
            <Shirt teamCode={p.team_code} isGoalkeeper={p.position === "GK"} size={24} className="shrink-0" />
            <span className="font-semibold">{p.name}</span>
            {(captain || vice) && (
              <span
                className={`grid size-5 place-items-center rounded-full text-[10px] font-bold ${captain ? "bg-accent-fill text-on-accent" : "bg-surface-3"}`}
              >
                {captain ? "C" : "V"}
              </span>
            )}
          </span>
        </th>
        <td>
          <Tag>{p.position}</Tag>
        </td>
        <td className="ui-num text-right text-ink-2">{p.price.toFixed(1)}</td>
        {gameweeks.map((gw, i) => {
          const g = p.gameweeks.find((x) => x.gameweek === gw);
          const c = cuts[i];
          const x = p.expected_points[i] ?? 0;
          const level = c && g?.fixtures ? gradeOf(x, c) : null;
          return (
            <td key={gw} className={`text-center ${i === s.gwIdx ? "bg-white/[0.03]" : ""}`}>
              <span
                className={`ui-num inline-block min-w-[3.2rem] rounded-[8px] px-1.5 py-1 text-[13px] font-semibold ${level ? LEVEL_FILL[level] : "text-muted"}`}
              >
                {x.toFixed(1)}
              </span>
              <span className="mt-1 block text-[11px] text-muted">{g?.fixtures || "Blank"}</span>
            </td>
          );
        })}
        <td className="ui-num text-right font-semibold">{p.expected_points_horizon_adjusted.toFixed(1)}</td>
        <td>
          <AvailabilityBadge player={p} />
        </td>
      </tr>
    );
  };
  return (
    <div className="-mx-2 overflow-x-auto px-2">
      <table className="ui-table min-w-[760px]">
        <caption className="sr-only">Expected points per gameweek for every player in the squad</caption>
        <thead>
          <tr>
            <th scope="col" className="text-left">
              Player
            </th>
            <th scope="col" className="text-left">
              Pos
            </th>
            <th scope="col" className="text-right">
              £m
            </th>
            {gameweeks.map((gw, i) => (
              <th key={gw} scope="col" className={`text-center ${i === s.gwIdx ? "text-ink" : ""}`}>
                GW{gw}
              </th>
            ))}
            <th scope="col" className="text-right">
              Total
            </th>
            <th scope="col" className="text-left">
              Status
            </th>
          </tr>
        </thead>
        <tbody>
          {starters.map(row)}
          <tr>
            <td colSpan={gameweeks.length + 5} className="ui-caption pt-6">
              Bench
            </td>
          </tr>
          {bench.map(row)}
        </tbody>
      </table>
    </div>
  );
}

/** What the analysis can't know, folded away by default. */
export function Notes({ s, open = false }: { s: Plan; open?: boolean }) {
  const data = s.data;
  if (!data) return null;
  const warnings = [...(s.team.entry?.notes ?? []), ...data.warnings];
  return (
    <div className="space-y-3">
      {warnings.length > 0 && (
        <ul className="space-y-1 rounded-media bg-warn-soft px-4 py-3 text-[14px]">
          {warnings.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      <details className="group" open={open}>
        <summary className="ui-caption cursor-pointer list-none hover:text-ink [&::-webkit-details-marker]:hidden">
          <span className="mr-1 inline-block transition-transform duration-300 group-open:rotate-90" aria-hidden="true">
            ›
          </span>
          What this can't know
        </summary>
        <ul className="mt-3 max-w-[80ch] list-disc space-y-1.5 pl-5 text-[13px] leading-[1.55] text-muted">
          {data.limitations.map((l) => (
            <li key={l}>{l}</li>
          ))}
          {s.team.entry && <li>{s.team.entry.free_transfers_note}</li>}
          <li>Planned transfers live in this browser only; make them in the FPL app to count.</li>
          <li>Sales use today's price, not FPL's selling price: type the real bank to correct it.</li>
        </ul>
      </details>
    </div>
  );
}

/** Errors from the squad analysis, with Retry. */
export function AnalysisError({ s }: { s: Plan }) {
  if (!s.analysis.error || !s.complete) return null;
  return (
    <p role="alert" className="text-[14px] text-bad">
      Couldn't analyse the squad: {s.analysis.error.message}{" "}
      <button type="button" className="ui-btn-2 ml-2" onClick={() => void s.analysis.refetch()}>
        Retry
      </button>
    </p>
  );
}
