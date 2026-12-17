/**
 * Variant B, "spotlight and cards": the top pick gets one large card with a huge number and its
 * five gameweeks as tiles; everyone else is a card in a grid with a small bar chart of their run.
 * Selecting players brings up a floating compare bar.
 */
import { useRef, type RefObject } from "react";
import type { Player } from "../../../api/endpoints";
import { AvailabilityBadge } from "../../../components/AvailabilityBadge";
import { ComparePanel } from "../../../features/compare/ComparePanel";
import { availability } from "../../../lib/format";
import { NOTE, perGw, useDifficulty, useModelStats, type Difficulty } from "../shared/data";
import { Chat, CompareCheck, FilterBar, FixtureTags, PlayerTags, SectionHead, Status, Tag } from "../shared/ui";
import { HORIZON, MAX_COMPARE, usePredictionsState, type PredictionsState } from "../shared/usePredictionsState";
import "./layout.css";

const headline = (p: Player, s: PredictionsState) =>
  s.filters.rankBy === "horizon" && p.expected_points_horizon_adjusted != null
    ? { value: p.expected_points_horizon_adjusted, label: `expected points, next ${HORIZON} GWs` }
    : { value: p.expected_points_adjusted, label: `expected points, GW${s.gameweeks[0] ?? ""}` };

function Intro() {
  const m = useModelStats();
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4 pt-14 pb-8">
      <div>
        <p className="ui-caption">{m ? `Gameweek ${m.gameweek} · ${m.season}` : " "}</p>
        <h1 className="mt-2 text-[40px] leading-[1.08] font-bold tracking-[-0.03em] sm:text-[48px]">This week's picks</h1>
      </div>
      {m && (
        <dl aria-label="Model evaluation" className="flex gap-6 sm:gap-8">
          <div className="flex flex-col-reverse">
            <dt className="ui-caption">Average error</dt>
            <dd className="ui-num text-[20px] font-semibold">{m.mae.toFixed(2)} pts</dd>
          </div>
          {m.captain !== null && (
            <div className="flex flex-col-reverse">
              <dt className="ui-caption">Captain per GW</dt>
              <dd className="ui-num text-[20px] font-semibold">{m.captain.toFixed(1)} pts</dd>
            </div>
          )}
          {m.improvement !== null && (
            <div className="flex flex-col-reverse">
              <dt className="ui-caption">Better than average</dt>
              <dd className="ui-num text-[20px] font-semibold">{(m.improvement * 100).toFixed(1)}%</dd>
            </div>
          )}
        </dl>
      )}
    </div>
  );
}

function Spotlight({ p, s, difficulty }: { p: Player; s: PredictionsState; difficulty: Difficulty }) {
  const xs = perGw(p, s.gameweeks);
  const max = Math.max(1, ...xs);
  const h = headline(p, s);
  return (
    <article aria-label={`Top pick: ${p.name}`} className="ui-card p-6 sm:p-10" data-selected={s.isSelected(p.full_name)}>
      <div className="flex items-start justify-between gap-4">
        <p className="ui-caption">Top pick</p>
        <CompareCheck p={p} s={s} />
      </div>
      <div className="mt-4 grid items-end gap-8 md:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0">
          <h2 className="truncate text-[40px] leading-[1.05] font-bold tracking-[-0.03em] sm:text-[56px]">{p.name}</h2>
          <p className="mt-4 flex flex-wrap items-center gap-1.5">
            <PlayerTags p={p} />
            <Tag>£{p.price.toFixed(1)}m</Tag>
            {availability(p) !== "fit" && <AvailabilityBadge player={p} />}
          </p>
        </div>
        <p className="text-left md:text-right">
          <span className="ui-xpts block text-(length:--b-spotlight-xpts)">{h.value.toFixed(1)}</span>
          <span className="ui-caption mt-2 block">{h.label}</span>
        </p>
      </div>
      <ol aria-label={`${p.name}, next ${s.gameweeks.length} gameweeks`} className="-mx-6 mt-10 flex snap-x gap-3 overflow-x-auto px-6 sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0">
        {s.gameweeks.map((gw, i) => (
          <li key={gw} className="flex min-w-[124px] snap-start flex-col gap-3 rounded-(--radius-media) bg-(--surface-2) p-4 sm:min-w-0">
            <span className="ui-caption">GW{gw}</span>
            <FixtureTags tags={difficulty(p, gw, i)} />
            <span className="ui-xpts text-[28px]">{(xs[i] ?? 0).toFixed(1)}</span>
            <span className="h-1 overflow-hidden rounded-full bg-(--surface-3)" aria-hidden="true">
              <span className="block h-full rounded-full bg-(--text)" style={{ width: `${(100 * (xs[i] ?? 0)) / max}%`, opacity: i === 0 ? 1 : 0.55 }} />
            </span>
          </li>
        ))}
      </ol>
    </article>
  );
}

function MiniBars({ xs, gameweeks, max }: { xs: readonly number[]; gameweeks: readonly number[]; max: number }) {
  return (
    <div className="grid grid-cols-5 gap-2" aria-hidden="true">
      {xs.map((x, i) => (
        <span key={gameweeks[i]} className="flex flex-col items-center gap-1.5">
          <span className="flex h-(--b-bar-h) w-2 items-end overflow-hidden rounded-full bg-(--surface-2)">
            <span
              className="block w-full rounded-full"
              style={{ height: `${(100 * x) / max}%`, background: i === 0 ? "var(--text)" : "var(--text-3)" }}
            />
          </span>
          <span className="ui-num text-[12px] text-(--text-3)">{x.toFixed(1)}</span>
        </span>
      ))}
    </div>
  );
}

function PlayerCard({ p, rank, s, difficulty, max }: { p: Player; rank: number; s: PredictionsState; difficulty: Difficulty; max: number }) {
  const h = headline(p, s);
  const xs = perGw(p, s.gameweeks);
  return (
    <li className="ui-card ui-card-hover flex flex-col gap-6 p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="ui-caption">#{rank}</p>
          <h3 className="mt-1 truncate text-[19px] font-semibold tracking-[-0.01em]">{p.name}</h3>
          <p className="mt-2 flex flex-wrap gap-1">
            <PlayerTags p={p} />
            <FixtureTags tags={difficulty(p, s.gameweeks[0] ?? 0, 0)} />
          </p>
        </div>
        <CompareCheck p={p} s={s} />
      </div>
      <div className="flex items-end justify-between gap-3">
        <p>
          <span className="ui-xpts block text-(length:--b-card-xpts)">{h.value.toFixed(1)}</span>
          <span className="ui-caption">{s.filters.rankBy === "horizon" ? `xPts, ${HORIZON} GWs` : "xPts"}</span>
        </p>
        <p className="text-right">
          <span className="ui-num block text-[15px] text-(--text-2)">£{p.price.toFixed(1)}m</span>
          {availability(p) !== "fit" && <AvailabilityBadge player={p} />}
        </p>
      </div>
      <MiniBars xs={xs} gameweeks={s.gameweeks} max={max} />
    </li>
  );
}

function Dock({ s, buttonRef }: { s: PredictionsState; buttonRef: RefObject<HTMLButtonElement | null> }) {
  if (s.selected.length === 0) return null;
  return (
    <div className="b-dock fixed bottom-6 left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 rounded-full border border-(--border-2) bg-(--nav-bg) py-2 pr-2 pl-5">
      <p className="ui-num text-[14px] whitespace-nowrap text-(--text-2)">
        {s.selected.length} of {MAX_COMPARE} selected
      </p>
      <button type="button" className="ui-btn-2 min-h-9" onClick={s.clearSelection}>
        Clear
      </button>
      <button ref={buttonRef} type="button" className="ui-btn min-h-9" disabled={!s.canCompare} onClick={s.openCompare}>
        Compare
      </button>
    </div>
  );
}

export function VariantB() {
  const s = usePredictionsState();
  const difficulty = useDifficulty();
  const compareButton = useRef<HTMLButtonElement>(null);
  const [top, ...rest] = s.players;
  const max = Math.max(1, ...s.players.flatMap((p) => perGw(p, s.gameweeks)));
  return (
    <div className="pb-32">
      <Intro />
      <FilterBar s={s} className="pb-8" />
      <p className="sr-only" aria-live="polite">
        {s.selectionFull ? `${MAX_COMPARE} players selected, the most you can compare.` : ""}
      </p>
      {s.comparing && (
        <div className="ui-card mb-8 p-7">
          <ComparePanel
            names={s.comparing}
            onClose={() => {
              s.closeCompare();
              compareButton.current?.focus();
            }}
          />
        </div>
      )}
      <Status s={s}>
        {top && <Spotlight p={top} s={s} difficulty={difficulty} />}
        {rest.length > 0 && (
          <section aria-labelledby="b-rest" className="mt-(--b-section-gap)">
            <SectionHead id="b-rest" title="Also worth a look" count={`${rest.length} players`} />
            <ol start={2} className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {rest.map((p, i) => (
                <PlayerCard key={`${p.full_name}-${p.team}`} p={p} rank={i + 2} s={s} difficulty={difficulty} max={max} />
              ))}
            </ol>
          </section>
        )}
      </Status>
      <p className="ui-caption mt-8 max-w-[80ch] leading-[1.6] font-normal">{NOTE}</p>
      <section aria-labelledby="b-ask" className="mt-(--b-section-gap)">
        <SectionHead id="b-ask" title="Ask the scout" />
        <Chat className="mt-6 [&_h2]:sr-only" />
      </section>
      <Dock s={s} buttonRef={compareButton} />
    </div>
  );
}
