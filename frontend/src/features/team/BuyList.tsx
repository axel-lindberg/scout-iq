/**
 * The buy list for an empty slot, in the new style: players for that position ranked by xPts over
 * the horizon, players sold this gameweek first (free to buy back), ones already in the squad left
 * out, and by default only ones you can afford.
 */
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Shirt } from "../../components/Shirt";
import { cannotBuy, slotAt } from "../../lib/plan";
import type { DraftView } from "./useDraftEditor";

const norm = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function BuyList({ s }: { s: DraftView }) {
  const id = useId();
  const slot = s.pickerSlot;
  const [search, setSearch] = useState("");
  const [affordable, setAffordable] = useState(true);
  const input = useRef<HTMLInputElement>(null);
  const position = slot ? (slotAt(s.draft, slot)?.position ?? "MID") : "MID";
  const sold = useMemo(() => s.prevIds.filter((x) => !s.ids.includes(x)), [s.prevIds, s.ids]);

  useEffect(() => {
    input.current?.focus();
  }, [slot]);

  const rows = useMemo(() => {
    if (!slot) return [];
    const q = norm(search.trim());
    return s.players
      .filter((p) => p.position === position && (!q || norm(`${p.full_name} ${p.name} ${p.team}`).includes(q)))
      .map((p) => ({
        p,
        why: cannotBuy(s.draft, slot, p, s.ts.bank, s.teamOf),
        wasSold: sold.includes(p.id),
      }))
      .filter((r) => r.why !== "in your squad" && (!affordable || r.why === null))
      .sort((a, b) => Number(b.wasSold) - Number(a.wasSold))
      .slice(0, 40);
  }, [slot, s.players, s.draft, s.ts.bank, s.teamOf, position, search, affordable, sold]);

  if (!slot) return null;
  const gw = s.gameweeks[s.gwIdx];
  return (
    <section aria-labelledby={`${id}-h`} className="ui-card p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 id={`${id}-h`} className="text-[18px] font-semibold tracking-[-0.02em]">
            Buy a {position}
          </h4>
          <p className="ui-caption mt-0.5">£{s.ts.bank.toFixed(1)}m in the bank</p>
        </div>
        <button
          type="button"
          aria-label="Close"
          className="ui-press grid size-9 place-items-center rounded-full text-ink-2 transition-colors duration-300 hover:bg-surface-hover hover:text-ink"
          onClick={s.closePicker}
        >
          <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4">
            <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <label htmlFor={`${id}-q`} className="sr-only">
          Search {position}s
        </label>
        <input
          ref={input}
          id={`${id}-q`}
          className="ui-input min-w-0 flex-1"
          type="search"
          autoComplete="off"
          placeholder={`Search ${position}s`}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") s.closePicker();
          }}
        />
        <button
          type="button"
          aria-pressed={affordable}
          className="ui-press rounded-full px-3.5 py-2 text-[13px] font-medium text-ink-2 transition-colors duration-300 hover:text-ink aria-pressed:bg-surface-3 aria-pressed:text-ink"
          onClick={() => {
            setAffordable((a) => !a);
          }}
        >
          Only affordable
        </button>
      </div>
      <ul aria-label={`${position}s to buy`} className="-mx-2 mt-3 max-h-[360px] overflow-y-auto">
        {rows.map(({ p, why, wasSold }) => (
          <li key={p.id}>
            <button
              type="button"
              aria-label={`Buy ${p.name}`}
              disabled={why !== null}
              className="ui-press flex w-full items-center gap-3 rounded-[12px] px-2 py-2.5 text-left transition-colors duration-300 hover:bg-surface-hover disabled:opacity-45 disabled:hover:bg-transparent"
              onClick={() => {
                s.pick(slot, p.id);
              }}
            >
              <Shirt teamCode={p.team_code} isGoalkeeper={p.position === "GK"} size={28} className="shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate text-[15px] font-semibold tracking-[-0.01em]">{p.name}</span>
                  {wasSold && <span className="ui-tag bg-accent-soft text-accent">Sold · free</span>}
                  {p.availability !== "fit" && (
                    <span
                      className={`size-1.5 shrink-0 rounded-full ${p.availability === "out" ? "bg-bad" : "bg-warn"}`}
                      title={p.status}
                    />
                  )}
                </span>
                <span className="block truncate text-[12px] text-muted">
                  {why ?? `${p.team} · £${p.price.toFixed(1)}m · ${p.fixtures[s.gwIdx] || "Blank"}`}
                </span>
              </span>
              <span className="text-right">
                <span className="ui-num block text-[17px] font-semibold">{(p.expected_points[s.gwIdx] ?? 0).toFixed(1)}</span>
                <span className="ui-caption text-[11px]">GW{gw}</span>
              </span>
              <span className="w-12 text-right">
                <span className="ui-num block text-[14px] text-ink-2">{p.expected_points_horizon_adjusted.toFixed(1)}</span>
                <span className="ui-caption text-[11px]">{s.gameweeks.length} GWs</span>
              </span>
            </button>
          </li>
        ))}
        {rows.length === 0 && (
          <li className="px-2 py-4 text-[14px] text-muted">{affordable ? "No one you can afford matches." : "No players match."}</li>
        )}
      </ul>
    </section>
  );
}
