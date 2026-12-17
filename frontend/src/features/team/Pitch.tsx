/**
 * Your XI for one gameweek on the pitch, the bench below. Click a player to select (then another
 * to swap); hover for C, V (armband) and × (sell); + on an empty slot buys. Under each chip: the
 * fixture and xPts coloured by grade, then the price.
 */
import { Shirt } from "../../components/Shirt";
import { LEVEL_FILL } from "../../lib/difficulty";
import { GRADE_NAME } from "../../lib/grade";
import { type Slot, type SlotRef, sameRef } from "../../lib/plan";
import { POSITION_ORDER } from "../../lib/squad";
import type { Plan } from "./usePlan";

const CHIP_W = "w-[64px] shrink-0 sm:w-[100px]";

function Empty({ s, slot, r }: { s: Plan; slot: Slot; r: SlotRef }) {
  const active = sameRef(s.pickerSlot, r);
  return (
    <li aria-label={`Empty ${slot.position} slot`} className={CHIP_W}>
      <button
        type="button"
        aria-label={`Add a ${slot.position}`}
        aria-expanded={active}
        className={`ui-press flex min-h-[94px] w-full flex-col items-center justify-center gap-1 rounded-[12px] border-[1.5px] border-dashed text-ink transition-colors duration-300 sm:min-h-[122px] ${active ? "border-accent bg-accent-soft" : "border-white/35 bg-black/15 hover:bg-black/25"}`}
        onClick={() => {
          s.add(r);
        }}
      >
        <span className="text-[26px] leading-none font-light" aria-hidden="true">
          +
        </span>
        <span className="text-[11px] font-semibold">{slot.position}</span>
      </button>
    </li>
  );
}

function Chip({ s, r, id, role, benchNo }: { s: Plan; r: SlotRef; id: number; role: "C" | "V" | null; benchNo?: number }) {
  const p = s.playerOf(id);
  const name = p?.name ?? `#${id}`;
  const isSel = sameRef(s.selected, r);
  const level = s.gradeAt(id);
  const hint = s.selected && !isSel ? s.swapHint(r) : null;
  const label = `${name}${role === "C" ? ", captain" : role === "V" ? ", vice-captain" : ""}${benchNo ? `, bench ${benchNo}` : ""}`;
  return (
    <li
      aria-label={label}
      className={`group/chip relative ${CHIP_W} transition-opacity duration-300 ${hint === false ? "opacity-40" : ""}`}
    >
      <button
        type="button"
        aria-pressed={isSel}
        aria-label={`Select ${name}`}
        className={`ui-press flex w-full flex-col items-center rounded-[12px] pt-1 transition-transform duration-300 hover:-translate-y-0.5 ${isSel ? "ring-2 ring-accent ring-offset-2 ring-offset-transparent" : hint ? "outline-[1.5px] outline-offset-2 outline-accent outline-dashed" : ""}`}
        onClick={() => {
          s.select(r);
        }}
      >
        <Shirt
          teamCode={p?.team_code}
          isGoalkeeper={p?.position === "GK"}
          size={58}
          className="h-auto w-11 drop-shadow-[0_6px_8px_rgb(0_0_0/0.5)] sm:w-[58px]"
        />
        <span className="-mt-1 flex w-full flex-col rounded-[8px] shadow-[0_6px_16px_rgb(0_0_0/0.45),0_0_0_1px_rgb(255_255_255/0.14)]">
          <span className="flex w-full items-center justify-center gap-1 rounded-t-[8px] bg-chip px-1 py-[3px] text-chip-ink">
            {p && p.availability !== "fit" && (
              <span className={`size-1.5 shrink-0 rounded-full ${p.availability === "out" ? "bg-bad" : "bg-warn"}`} aria-hidden="true" />
            )}
            <span className="truncate text-[11px] font-semibold tracking-[-0.01em] sm:text-[12px]">{name}</span>
          </span>
          <span
            className={`flex w-full flex-col items-center rounded-b-[8px] px-1 py-[3px] sm:flex-row sm:justify-between sm:gap-1 sm:px-1.5 ${level ? LEVEL_FILL[level] : "bg-surface-2 text-ink"}`}
            data-fdr={level ?? undefined}
            title={level ? `${GRADE_NAME[level]} this gameweek` : undefined}
          >
            <span className="max-w-full truncate text-[10px] font-medium sm:text-[11px]">{p?.fixtures[s.gwIdx] || "Blank"}</span>
            <span className="ui-num text-[12px] font-semibold sm:text-[13px]">
              {(p?.expected_points[s.gwIdx] ?? 0).toFixed(1)}
              {level && <span className="sr-only">, {GRADE_NAME[level]}</span>}
            </span>
          </span>
        </span>
        <span className="ui-num mt-1 rounded-full bg-black/35 px-1.5 text-[10px] font-medium text-white/85 sm:text-[11px]">
          <span className="sr-only">price </span>£{(p?.price ?? 0).toFixed(1)}m
        </span>
      </button>
      {r.part === "xi" && (
        <span className="absolute -top-1 -left-1 flex flex-col gap-1">
          {(["C", "V"] as const).map((k) => {
            const on = role === k;
            const shown = on || isSel;
            return (
              <button
                key={k}
                type="button"
                aria-pressed={on}
                aria-label={`Make ${name} ${k === "C" ? "captain" : "vice-captain"}`}
                title={k === "C" ? "Captain: points ×2" : "Vice-captain: takes over if the captain doesn't play"}
                className={`ui-press grid size-[22px] place-items-center rounded-full text-[11px] font-bold shadow-[0_2px_6px_rgb(0_0_0/0.4)] transition-[opacity,background-color,color] duration-300 ${
                  on
                    ? k === "C"
                      ? "bg-accent-fill text-on-accent"
                      : "bg-ink text-bg"
                    : "bg-surface-3 text-ink-2 hover:bg-accent-fill hover:text-on-accent"
                } ${shown ? "visible opacity-100" : "invisible opacity-0 group-has-[:focus-visible]/chip:visible group-has-[:focus-visible]/chip:opacity-100 group-hover/chip:visible group-hover/chip:opacity-100"}`}
                onClick={() => {
                  if (!on) (k === "C" ? s.makeCaptain : s.makeVice)(r.index);
                }}
              >
                {k}
              </button>
            );
          })}
        </span>
      )}
      <button
        type="button"
        aria-label={`Remove ${name}`}
        title={`Remove ${name} (then pick a replacement)`}
        className={`ui-press absolute -top-1 -right-1 grid size-[22px] place-items-center rounded-full bg-surface-3 text-[13px] leading-none text-ink-2 shadow-[0_2px_6px_rgb(0_0_0/0.4)] transition-[opacity,background-color,color] duration-300 group-has-[:focus-visible]/chip:opacity-100 group-hover/chip:opacity-100 hover:bg-bad hover:text-white [@media(pointer:coarse)]:opacity-100 ${isSel ? "opacity-100" : "opacity-0"}`}
        onClick={() => {
          s.remove(r);
        }}
      >
        <span aria-hidden="true">×</span>
      </button>
    </li>
  );
}

export function Pitch({ s }: { s: Plan }) {
  const { draft } = s;
  const slot = (x: Slot, r: SlotRef, role: "C" | "V" | null, benchNo?: number) =>
    x.id === null ? (
      <Empty key={`${r.part}${r.index}`} s={s} slot={x} r={r} />
    ) : (
      <Chip key={`${r.part}${r.index}`} s={s} r={r} id={x.id} role={role} benchNo={benchNo} />
    );
  return (
    <figure aria-label={`Your team for gameweek ${s.gw}`}>
      <div className="pitch relative overflow-hidden rounded-card px-1 pt-5 pb-8 sm:px-6 sm:pt-7 sm:pb-12">
        <div className="pitch-box pointer-events-none absolute top-0 left-1/2 h-[17%] w-[58%] -translate-x-1/2" aria-hidden="true">
          <div className="pitch-box mx-auto h-[40%] w-[45%]" />
        </div>
        <div className="relative space-y-4 sm:space-y-7">
          {POSITION_ORDER.map((pos) => (
            <ul key={pos} aria-label={pos} className="flex justify-center gap-1 sm:gap-5">
              {draft.xi.map((x, index) =>
                x.position === pos
                  ? slot(x, { part: "xi", index }, index === draft.captain ? "C" : index === draft.vice ? "V" : null)
                  : null,
              )}
            </ul>
          ))}
        </div>
      </div>
      <div className="mt-3 rounded-tile bg-surface-2 px-1 pt-3 pb-4 sm:px-6">
        <p className="ui-caption mb-2 text-center">Bench, in order</p>
        <ul aria-label="Bench" className="flex justify-center gap-1 sm:gap-5">
          {draft.bench.map((x, index) => slot(x, { part: "bench", index }, null, index + 1))}
        </ul>
      </div>
      <figcaption className="ui-caption mt-3 leading-[1.6] font-normal">
        Click a player, then another, to substitute. Hover a player for C (captain, points ×2), V (vice-captain) and × (sell); + buys. The
        bottom colour grades the xPts against every player that gameweek: dark green = top 2%, green = top 20%, red = bottom 30%.
      </figcaption>
    </figure>
  );
}
