/**
 * Variant C: card-based, sporty matchday feel. A dark floodlit hero with the filters as pills,
 * the top three as big podium cards, then a grid of player cards with the club shirt, a chunky
 * xPts number and a five-gameweek fixture strip whose bars show the expected points.
 */
import { useId, useRef } from "react";
import type { Player } from "../../../api/endpoints";
import { useStatus } from "../../../api/queries";
import { AvailabilityBadge } from "../../../components/AvailabilityBadge";
import { Shirt } from "../../../components/Shirt";
import { ChatPanel } from "../../../features/chat/ChatPanel";
import { ComparePanel } from "../../../features/compare/ComparePanel";
import { POSITIONS } from "../../../features/predictions/filterValues";
import { fixtureOf, perGw, useLeague, type League } from "../shared/data";
import { HORIZON, MAX_COMPARE, usePredictionsState, type PredictionsState } from "../shared/usePredictionsState";
import "./tokens.css";

const POS_COLOR: Record<string, string> = {
  GK: "var(--c-pos-gk)",
  DEF: "var(--c-pos-def)",
  MID: "var(--c-pos-mid)",
  FWD: "var(--c-pos-fwd)",
};

function PosChip({ pos, dark = false }: { pos: string; dark?: boolean }) {
  return (
    <span
      className="inline-flex h-5 items-center rounded-full px-2 text-[11px] font-bold tracking-[0.06em]"
      style={{ background: POS_COLOR[pos], color: pos === "GK" ? "#1a1400" : "#fff", boxShadow: dark ? "none" : undefined }}
    >
      {pos}
    </span>
  );
}

function Pill({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className="c-press h-9 rounded-full border border-white/15 px-4 font-(family-name:--c-display) text-[16px] font-bold tracking-[0.04em] text-white/75 uppercase hover:border-white/40 hover:text-white aria-pressed:border-(--c-volt) aria-pressed:bg-(--c-volt) aria-pressed:text-(--c-on-volt)"
    >
      {children}
    </button>
  );
}

function Hero({ s }: { s: PredictionsState }) {
  const id = useId();
  const { data } = useStatus();
  const mae = data?.model_card.mae?.LightGBM;
  const cap = data?.model_card.captain_points_per_gw?.LightGBM;
  const field =
    "h-9 rounded-full border border-white/15 bg-white/5 px-4 text-[14px] text-white placeholder:text-white/40 hover:border-white/40 focus:border-(--c-volt)";
  return (
    <section aria-labelledby="c-title" className="c-hero relative overflow-hidden rounded-(--c-radius-xl) px-5 py-7 text-white sm:px-8 sm:py-9">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="font-(family-name:--c-display) text-[15px] font-bold tracking-[0.14em] text-(--c-volt) uppercase">
            {data ? `Gameweek ${data.gameweek} · Matchday picks` : "Matchday picks"}
          </p>
          <h2 id="c-title" className="mt-1 font-(family-name:--c-display) text-[clamp(3rem,9vw,5.5rem)] leading-[0.86] font-bold tracking-[-0.01em] uppercase">
            Top picks
          </h2>
        </div>
        {mae !== undefined && (
          <dl aria-label="Model evaluation" className="flex gap-3">
            {[
              ["Avg error", mae.toFixed(2)],
              ["Captain / GW", cap !== undefined ? cap.toFixed(1) : "–"],
            ].map(([l, v]) => (
              <div key={l} className="rounded-(--c-radius) bg-white/8 px-4 py-2.5 backdrop-blur">
                <dt className="text-[11px] font-semibold tracking-[0.08em] text-white/60 uppercase">{l}</dt>
                <dd className="font-(family-name:--c-display) text-[30px] leading-none font-bold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      <div className="-mx-5 mt-7 flex items-center gap-2 overflow-x-auto px-5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&>*]:shrink-0" role="group" aria-label="Filters">
        <div role="group" aria-label="Position" className="flex gap-2">
          {["", ...POSITIONS].map((p) => (
            <Pill
              key={p || "all"}
              pressed={s.filters.position === p}
              onClick={() => {
                s.setFilter({ position: p });
              }}
            >
              {p || "All"}
            </Pill>
          ))}
        </div>
        <span className="mx-1 hidden h-6 w-px bg-white/15 sm:block" aria-hidden="true" />
        <div role="group" aria-label="Rank by" className="flex gap-2">
          <Pill
            pressed={s.filters.rankBy === "next"}
            onClick={() => {
              s.setFilter({ rankBy: "next" });
            }}
          >
            This GW
          </Pill>
          <Pill
            pressed={s.filters.rankBy === "horizon"}
            onClick={() => {
              s.setFilter({ rankBy: "horizon" });
            }}
          >
            Next {HORIZON}
          </Pill>
        </div>
        <label htmlFor={`${id}-price`} className="sr-only">
          Max £m
        </label>
        <input
          id={`${id}-price`}
          className={`${field} w-28 tabular-nums`}
          type="number"
          inputMode="decimal"
          min={3.5}
          max={16}
          step={0.5}
          placeholder="Max £m"
          value={s.filters.maxPrice}
          onChange={(e) => {
            s.setFilter({ maxPrice: e.target.value });
          }}
        />
        <label htmlFor={`${id}-team`} className="sr-only">
          Team
        </label>
        <input
          id={`${id}-team`}
          className={`${field} w-28`}
          type="text"
          autoComplete="off"
          placeholder="Team"
          value={s.filters.team}
          onChange={(e) => {
            s.setFilter({ team: e.target.value });
          }}
        />
        <p className="ml-auto text-[13px] text-white/60" aria-live="polite">
          {s.updating ? "Updating…" : ""}
        </p>
      </div>
    </section>
  );
}

function Strip({ p, gameweeks, max, dark }: { p: Player; gameweeks: readonly number[]; max: number; dark: boolean }) {
  const xs = perGw(p, gameweeks);
  return (
    <ol aria-label={`Next ${gameweeks.length} gameweeks`} className="grid grid-cols-5 gap-1">
      {xs.map((x, i) => {
        const gw = gameweeks[i] ?? 0;
        const fx = fixtureOf(p, gw, i);
        return (
          <li key={gw} className={`flex flex-col items-center gap-1 rounded-(--c-radius-sm) px-0.5 py-1.5 ${dark ? "bg-white/6" : "bg-surface-2"}`}>
            <span className="flex h-9 w-2.5 items-end overflow-hidden rounded-full" aria-hidden="true">
              <span
                className="block w-full rounded-full"
                style={{ height: `${Math.max(6, Math.round((100 * x) / max))}%`, background: dark ? "var(--c-volt)" : i === 0 ? "var(--accent)" : "color-mix(in srgb, var(--accent) 55%, var(--surface-2))" }}
              />
            </span>
            <span className={`font-(family-name:--c-display) text-[15px] leading-none font-bold tabular-nums ${dark ? "text-white" : ""}`}>{x.toFixed(1)}</span>
            <span className={`text-[10px] leading-none font-medium whitespace-nowrap ${dark ? "text-white/60" : "text-muted"}`}>
              <span className="sr-only">GW{gw} </span>
              {fx ? fx.replace(" (", " ").replace(")", "") : "—"}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function CompareToggle({ p, s, dark }: { p: Player; s: PredictionsState; dark: boolean }) {
  const checked = s.isSelected(p.full_name);
  return (
    <label
      className={`c-press inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold has-checked:border-transparent has-disabled:cursor-not-allowed has-disabled:opacity-40 has-focus-visible:outline-2 has-focus-visible:outline-accent ${
        dark ? "border-white/20 text-white has-checked:bg-(--c-volt) has-checked:text-(--c-on-volt)" : "border-line has-checked:bg-ink has-checked:text-white"
      }`}
    >
      <input
        type="checkbox"
        className="sr-only"
        aria-label={`Select ${p.name} to compare`}
        checked={checked}
        disabled={!checked && s.selectionFull}
        onChange={(e) => {
          s.toggle(p.full_name, e.target.checked);
        }}
      />
      <span aria-hidden="true">{checked ? "✓ Comparing" : "+ Compare"}</span>
    </label>
  );
}

function Card({ p, rank, s, league, max, podium }: { p: Player; rank: number; s: PredictionsState; league: League; max: number; podium: boolean }) {
  const horizon = s.filters.rankBy === "horizon" && p.expected_points_horizon_adjusted != null;
  const big = horizon ? (p.expected_points_horizon_adjusted ?? 0) : p.expected_points_adjusted;
  const dark = podium;
  return (
    <li
      className={`c-card relative flex flex-col gap-4 overflow-hidden rounded-(--c-radius) p-4 ${
        dark ? "c-hero text-white [--muted:rgb(255_255_255/0.62)] sm:p-5" : "border border-line bg-surface"
      }`}
    >
      <div className="flex items-start gap-3">
        <Shirt teamCode={league.teamCode(p.team)} isGoalkeeper={p.position === "GK"} size={dark ? 64 : 44} className="shrink-0 drop-shadow-[0_4px_6px_rgb(0_0_0/0.25)]" />
        <div className="min-w-0 flex-1">
          <p className={`text-[12px] font-semibold ${dark ? "text-white/60" : "text-muted"}`}>
            <span className="sr-only">Rank </span>#{rank} · {p.team}
          </p>
          <h3 className={`truncate font-(family-name:--c-display) leading-[0.95] font-bold tracking-[0.01em] uppercase ${dark ? "text-[32px]" : "text-[24px]"}`}>{p.name}</h3>
          <p className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <PosChip pos={p.position} dark={dark} />
            <span className={`rounded-full px-2 py-px text-[11px] font-semibold tabular-nums ${dark ? "bg-white/10" : "bg-surface-2"}`}>£{p.price.toFixed(1)}m</span>
            <AvailabilityBadge player={p} />
          </p>
        </div>
        <div className="relative text-right">
          <p className={`font-(family-name:--c-display) leading-[0.85] font-bold tabular-nums ${dark ? "text-[64px] text-(--c-volt)" : "text-[44px] text-accent"}`}>{big.toFixed(1)}</p>
          <p className={`text-[11px] font-semibold tracking-[0.08em] uppercase ${dark ? "text-white/60" : "text-muted"}`}>{horizon ? `xPts · ${HORIZON} GWs` : "xPts"}</p>
        </div>
      </div>
      <Strip p={p} gameweeks={s.gameweeks} max={max} dark={dark} />
      <div className="mt-auto flex items-center justify-between gap-2">
        <p className={`text-[12px] ${dark ? "text-white/70" : "text-muted"}`}>
          Next: <span className="font-semibold">{p.fixtures || "blank"}</span>
        </p>
        <CompareToggle p={p} s={s} dark={dark} />
      </div>
    </li>
  );
}

function CompareBar({ s, buttonRef }: { s: PredictionsState; buttonRef: React.RefObject<HTMLButtonElement | null> }) {
  if (s.selected.length === 0) return null;
  return (
    <div className="sticky bottom-3 z-20 mt-4 flex flex-wrap items-center gap-2 rounded-full bg-(--c-night) py-2 pr-2 pl-5 text-white shadow-[0_12px_32px_rgb(13_27_20/0.35)]">
      <p className="font-(family-name:--c-display) text-[16px] font-bold tracking-[0.06em] uppercase">
        {s.selected.length}/{MAX_COMPARE}
      </p>
      <ul className="hidden min-w-0 flex-1 gap-1 overflow-hidden sm:flex">
        {s.selected.map((n) => (
          <li key={n} className="truncate rounded-full bg-white/10 px-2.5 py-0.5 text-[12px]">
            {n}
          </li>
        ))}
      </ul>
      <button type="button" className="c-press ml-auto px-2 text-[13px] text-white/70 hover:text-white" onClick={s.clearSelection}>
        Clear
      </button>
      <button
        ref={buttonRef}
        type="button"
        disabled={!s.canCompare}
        className="c-press h-9 rounded-full bg-(--c-volt) px-5 font-(family-name:--c-display) text-[16px] font-bold tracking-[0.06em] text-(--c-on-volt) uppercase disabled:opacity-40"
        onClick={s.openCompare}
      >
        Compare
      </button>
    </div>
  );
}

export function VariantC() {
  const s = usePredictionsState();
  const league = useLeague();
  const compareButton = useRef<HTMLButtonElement>(null);
  const max = Math.max(1, ...s.players.flatMap((p) => perGw(p, s.gameweeks)));
  const podium = s.players.slice(0, 3);
  const rest = s.players.slice(3);
  return (
    <div className="flex flex-col gap-(--c-gap)">
      <Hero s={s} />
      <p className="sr-only" aria-live="polite">
        {s.selectionFull ? `${MAX_COMPARE} players selected, the most you can compare.` : ""}
      </p>
      {s.comparing && (
        <div className="rounded-(--c-radius) border border-line bg-surface p-4">
          <ComparePanel
            names={s.comparing}
            onClose={() => {
              s.closeCompare();
              compareButton.current?.focus();
            }}
          />
        </div>
      )}
      <div className="grid items-start gap-(--c-gap) 2xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className={`min-w-0 ${s.isPlaceholderData ? "opacity-60" : ""}`}>
          {s.isPending ? (
            <p className="py-16 text-center text-muted">Loading predictions…</p>
          ) : s.error ? (
            <p role="alert" className="py-16 text-center text-bad">
              Couldn't load predictions: {s.error.message}{" "}
              <button type="button" className="ml-2 underline" onClick={() => void s.refetch()}>
                Retry
              </button>
            </p>
          ) : s.players.length === 0 ? (
            <p className="py-16 text-center text-muted">No players match these filters.</p>
          ) : (
            <>
              <h3 className="sr-only">Top three</h3>
              <ol className="grid gap-(--c-gap) md:grid-cols-3">
                {podium.map((p, i) => (
                  <Card key={`${p.full_name}-${p.team}`} p={p} rank={i + 1} s={s} league={league} max={max} podium />
                ))}
              </ol>
              {rest.length > 0 && (
                <>
                  <h3 className="mt-8 mb-3 font-(family-name:--c-display) text-[22px] font-bold tracking-[0.04em] uppercase">The rest of the top {s.players.length}</h3>
                  <ol start={4} className="grid gap-(--c-gap) sm:grid-cols-2 xl:grid-cols-3">
                    {rest.map((p, i) => (
                      <Card key={`${p.full_name}-${p.team}`} p={p} rank={i + 4} s={s} league={league} max={max} podium={false} />
                    ))}
                  </ol>
                </>
              )}
            </>
          )}
          <CompareBar s={s} buttonRef={compareButton} />
          <p className="mt-6 max-w-[80ch] text-[12px] text-muted">
            xPts = expected points × chance of playing. Typical error ≈ 1.9 pts per player per match, so close calls are ties. The
            strip shows the next {HORIZON} gameweeks: bar height = xPts; later weeks are less certain. Doubles add both fixtures;
            blanks are 0.
          </p>
        </div>
        <aside aria-label="Ask the scout" className="2xl:sticky 2xl:top-4 [&>section]:rounded-(--c-radius)">
          <ChatPanel />
        </aside>
      </div>
    </div>
  );
}
