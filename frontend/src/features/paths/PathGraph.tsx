/**
 * The tree, left to right: your squad as loaded, then one column per gameweek. Each card is one
 * gameweek's team (points, transfers against the card before); the last card of a path shows the
 * path's total, and how far it is behind the best path over the same gameweeks.
 */
import type { PathNode } from "../../lib/pathTree";
import { pathTo, ROOT } from "../../lib/pathTree";
import type { PathsModel } from "./usePathTree";

const W = 156;
const H = 132;
const GX = 32;
const GY = 16;
const GHOST_H = 48;

const x = (col: number) => col * (W + GX);
const y = (row: number) => row * (H + GY);

/** "Salah → Palmer" per position; anything left over unpaired. */
function moves(s: PathsModel, outs: readonly number[], ins: readonly number[]): string[] {
  const left = [...ins];
  const name = (id: number) => s.playerOf(id)?.name ?? `#${String(id)}`;
  const lines = outs.map((o) => {
    const k = left.findIndex((i) => s.playerOf(i)?.position === s.playerOf(o)?.position);
    const inn = k >= 0 ? left.splice(k, 1)[0] : undefined;
    return inn === undefined ? `${name(o)} out` : `${name(o)} → ${name(inn)}`;
  });
  return [...lines, ...left.map((i) => `${name(i)} in`)];
}

function RootCard({ s }: { s: PathsModel }) {
  const on = s.selectedId === ROOT;
  const first = s.gameweeks[0] ?? 0;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`Your squad before GW${String(first)}, no changes`}
      className={`ui-press absolute flex flex-col rounded-tile border p-3.5 text-left transition-colors duration-300 ${on ? "border-accent bg-accent-soft" : "border-divider bg-surface-2 hover:bg-surface-hover"}`}
      style={{ left: x(0), top: 0, width: W, height: H }}
      onClick={() => {
        s.select(ROOT);
      }}
    >
      <span className="ui-caption">Start</span>
      <span className="mt-1 text-[17px] font-semibold tracking-[-0.01em]">Your squad</span>
      <span className="mt-0.5 text-[12px] text-muted">Before GW{first}, no changes</span>
      <span className="ui-num mt-auto text-[12px] text-ink-2">
        £{s.team.bank.toFixed(1)}m · {s.team.freeTransfers} FT
      </span>
    </button>
  );
}

function NodeCard({ s, n, col, row }: { s: PathsModel; n: PathNode; col: number; row: number }) {
  const st = s.stats.get(n.id);
  if (!st) return null;
  const on = s.selectedId === n.id;
  const leaf = s.isLeaf(n.id);
  const gw = s.gameweeks[st.gwIdx] ?? 0;
  const lines = moves(s, st.outs, st.ins);
  const shown = lines.slice(0, 2);
  const behind = leaf ? s.behindBest(n.id) : null;
  const isBest = behind !== null && behind < 0.05;
  const problem = s.problemOf(n.id);
  const name = s.pathName.get(n.id);
  const label = [
    `GW${String(gw)}`,
    `${st.points.toFixed(1)} points`,
    lines.length ? lines.join(", ") : "no transfers",
    st.state.hits > 0 ? `${String(st.state.hits)} point hit` : "",
    n.manual ? "own lineup" : "",
    `${String(st.state.freeLeft)} free transfer${st.state.freeLeft === 1 ? "" : "s"} and £${st.state.bank.toFixed(1)}m left`,
    leaf ? `${name ?? "path"} total ${st.total.toFixed(1)}${isBest ? ", best" : ""}` : "",
    problem ?? "",
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      className={`ui-press absolute flex flex-col overflow-hidden rounded-tile border text-left transition-colors duration-300 ${on ? "border-accent bg-accent-soft" : "border-divider bg-surface hover:bg-surface-hover"}`}
      style={{ left: x(col), top: y(row), width: W, height: H }}
      onClick={() => {
        s.select(n.id);
      }}
    >
      <span className="flex flex-1 flex-col px-3.5 pt-3">
        <span className="flex items-center justify-between gap-2">
          <span className={`ui-caption ${on ? "text-accent" : ""}`}>GW{gw}</span>
          <span className="ui-num truncate text-[11px] text-ink-2" title="Free transfers and bank left after this gameweek's transfers">
            {st.state.freeLeft} FT · <span className={st.state.bank < -1e-9 ? "text-bad" : ""}>£{st.state.bank.toFixed(1)}m</span>
          </span>
        </span>
        <span className="mt-0.5 flex items-center justify-between gap-2">
          <span className="ui-num text-[24px] leading-tight font-semibold tracking-[-0.02em]">{st.points.toFixed(1)}</span>
          <span className="flex items-center gap-1.5">
            {st.state.hits > 0 && <span className="ui-num text-[12px] font-semibold text-bad">−{st.state.hits}</span>}
            {n.manual && (
              <span className="text-[11px] text-ink-2" title="Lineup set by hand">
                own XI
              </span>
            )}
            {problem && <span className="size-2 rounded-full bg-warn" title={problem} />}
          </span>
        </span>
        <span className="mt-1 flex min-h-0 flex-col text-[12px] leading-[1.35]">
          {lines.length === 0 ? (
            <span className="text-muted">No transfers</span>
          ) : (
            shown.map((l) => (
              <span key={l} className="truncate text-ink-2">
                {l}
              </span>
            ))
          )}
          {lines.length > shown.length && <span className="text-muted">+{lines.length - shown.length} more</span>}
        </span>
      </span>
      {leaf && (
        <span className={`flex items-baseline justify-between gap-2 px-3.5 py-2 ${isBest ? "bg-accent-fill text-on-accent" : "bg-surface-3"}`}>
          <span className={`text-[11px] font-medium ${isBest ? "" : "text-ink-2"}`}>{name}</span>
          <span className="ui-num text-[15px] font-semibold">
            {st.total.toFixed(1)}
            {behind !== null && !isBest && <span className="ml-1 text-[11px] font-medium text-bad">−{behind.toFixed(1)}</span>}
          </span>
        </span>
      )}
    </button>
  );
}

export function PathGraph({ s }: { s: PathsModel }) {
  const cols = s.gameweeks.length + 1;
  const width = x(cols - 1) + W;
  const height = y(s.rows - 1) + H;
  const at = new Map(s.placed.map((p) => [p.id, p]));
  /** The connectors from the start to the selected card are drawn in the accent colour. */
  const onPath = new Set(pathTo(s.tree, s.selectedId).map((n) => n.id));
  const ghosts = s.placed.filter((p) => s.isLeaf(p.id) && s.canAddAfter(p.id));
  const mid = (row: number) => y(row) + H / 2;
  const curve = (c1: number, r1: number, c2: number, r2: number) => {
    const x1 = x(c1) + W;
    const x2 = x(c2);
    const m = (x1 + x2) / 2;
    return `M${String(x1)} ${String(mid(r1))} C${String(m)} ${String(mid(r1))} ${String(m)} ${String(mid(r2))} ${String(x2)} ${String(mid(r2))}`;
  };

  return (
    <div className="-mx-(--page-pad) overflow-x-auto px-(--page-pad) pb-2">
      <div className="relative mb-2" style={{ width }} aria-hidden="true">
        <div className="relative h-5">
          {s.gameweeks.map((g, k) => (
            <span key={g} className="ui-caption absolute" style={{ left: x(k + 1), width: W }}>
              GW{g}
            </span>
          ))}
        </div>
      </div>
      <div className="relative" style={{ width, height }} role="group" aria-label="Paths, one card per gameweek">
        <svg className="pointer-events-none absolute inset-0" width={width} height={height} aria-hidden="true">
          {/* The selected path last, so no grey connector is drawn over it. */}
          {[...s.tree.nodes.filter((n) => !onPath.has(n.id)), ...s.tree.nodes.filter((n) => onPath.has(n.id))].map((n) => {
            const a = at.get(n.parent);
            const b = at.get(n.id);
            if (!a || !b) return null;
            const on = onPath.has(n.id);
            return (
              <path
                key={n.id}
                data-on-path={on || undefined}
                d={curve(a.col, a.row, b.col, b.row)}
                fill="none"
                stroke={on ? "var(--accent)" : "var(--border-btn)"}
                strokeWidth={on ? 2 : 1.5}
              />
            );
          })}
          {ghosts.map((p) => (
            <path key={p.id} d={curve(p.col, p.row, p.col + 1, p.row)} fill="none" stroke="var(--border-3)" strokeWidth={1.5} strokeDasharray="4 4" />
          ))}
        </svg>
        <RootCard s={s} />
        {s.placed.map((p) => {
          const n = s.tree.nodes.find((m) => m.id === p.id);
          return n ? <NodeCard key={p.id} s={s} n={n} col={p.col} row={p.row} /> : null;
        })}
        {ghosts.map((p) => {
          const gw = s.gameweeks[p.col] ?? 0;
          return (
            <button
              key={`ghost-${p.id}`}
              type="button"
              aria-label={`Add GW${String(gw)}${gw === s.gameweeks.at(-1) ? "" : `–${String(s.gameweeks.at(-1) ?? 0)}`} after ${p.id === ROOT ? "your squad" : `GW${String(s.gameweeks[p.col - 1] ?? 0)} (${s.pathName.get(p.id) ?? ""})`}`}
              className="ui-press absolute grid place-items-center rounded-tile border-[1.5px] border-dashed border-border-btn text-[13px] font-medium text-ink-2 transition-colors duration-300 hover:border-accent hover:text-accent"
              style={{ left: x(p.col + 1), top: mid(p.row) - GHOST_H / 2, width: W, height: GHOST_H }}
              onClick={() => {
                s.addAfter(p.id);
              }}
            >
              + GW{gw}
              {gw === s.gameweeks.at(-1) ? "" : `–${String(s.gameweeks.at(-1) ?? 0)}`}
            </button>
          );
        })}
      </div>
    </div>
  );
}
