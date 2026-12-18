/**
 * Editing one draft on the pitch: select a player (then another to swap), sell, buy into an empty
 * slot, the armband. Shared by the My team planner and the Paths page; `edit` decides what a change
 * does (carry it into later gameweeks, save it...).
 */
import { useState } from "react";
import type { PlayerOption } from "../../api/endpoints";
import {
  cannotSwap,
  type Draft,
  fillAt,
  removeAt,
  sameRef,
  setCaptain,
  setVice,
  type SlotRef,
  slotAt,
  swap,
} from "../../lib/plan";

export function useDraftEditor(draft: Draft, edit: (next: Draft) => void, playerOf: (id: number) => PlayerOption | undefined) {
  const [selected, setSelected] = useState<SlotRef | null>(null);
  const [picking, setPicking] = useState<SlotRef | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const change = (next: Draft) => {
    edit(next);
    setMessage(null);
  };
  /** Forget the selection, the open buy list and any message (e.g. on another gameweek). */
  const clear = () => {
    setSelected(null);
    setPicking(null);
    setMessage(null);
  };
  const select = (r: SlotRef) => {
    setPicking(null);
    if (selected === null || sameRef(selected, r)) {
      setSelected(sameRef(selected, r) ? null : r);
      setMessage(null);
      return;
    }
    const why = cannotSwap(draft, selected, r);
    if (why === null) {
      change(swap(draft, selected, r));
      setSelected(null);
    } else if (selected.part === "xi" && r.part === "xi") {
      setSelected(r);
      setMessage(null);
    } else setMessage(why);
  };
  const remove = (r: SlotRef) => {
    change(removeAt(draft, r));
    setSelected(null);
    setPicking(r);
  };
  const add = (r: SlotRef) => {
    setSelected(null);
    setPicking(sameRef(picking, r) ? null : r);
  };
  const pick = (slot: SlotRef, id: number) => {
    change(fillAt(draft, slot, id));
    setPicking(null);
  };
  /** The armband for starter `index` (C or V); a captain made vice swaps with the vice, and so on. */
  const makeCaptain = (index: number) => {
    change(setCaptain(draft, index));
    setSelected(null);
  };
  const makeVice = (index: number) => {
    change(setVice(draft, index));
    setSelected(null);
  };
  const cancel = () => {
    setSelected(null);
    setMessage(null);
  };

  const selSlot = selected ? slotAt(draft, selected) : undefined;
  const selName = selSlot && selSlot.id !== null ? (playerOf(selSlot.id)?.name ?? "") : "";
  const pickerSlot = picking && slotAt(draft, picking)?.id === null ? picking : null;

  return {
    selected,
    selSlot,
    selName,
    message,
    setMessage,
    pickerSlot,
    clear,
    select,
    remove,
    add,
    pick,
    makeCaptain,
    makeVice,
    cancel,
    closePicker: () => {
      setPicking(null);
    },
    swapHint: (r: SlotRef) => (selected ? cannotSwap(draft, selected, r) === null : null),
  };
}

export type DraftEditor = ReturnType<typeof useDraftEditor>;

/** What the pitch, the buy list and the selection bar need: one gameweek's draft and its editor. */
export interface DraftView extends Omit<DraftEditor, "setMessage" | "clear"> {
  draft: Draft;
  gw: number;
  gwIdx: number;
  gameweeks: readonly number[];
  players: readonly PlayerOption[];
  /** The squad now and the week before (players sold this week are free to buy back). */
  ids: readonly number[];
  prevIds: readonly number[];
  ts: { bank: number };
  playerOf: (id: number) => PlayerOption | undefined;
  teamOf: (id: number) => string;
  gradeAt: (id: number, k?: number) => 1 | 2 | 3 | 4 | 5 | null;
}
