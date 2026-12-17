import { useEffect, useId, useRef, useState } from "react";
import { Shirt } from "../../components/Shirt";
import type { FixturesView } from "./useFixturesView";

/**
 * A "Teams" dropdown: every club with its shirt; tap to add or remove, the menu stays open until you
 * click elsewhere (or press Escape). No choice = every team; Clear goes back to that.
 */
export function TeamPicker({ v }: { v: FixturesView }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const chosen = new Set(v.selected ?? []);
  const alpha = v.teams.toSorted((a, b) => a.name.localeCompare(b.name));

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  const toggle = (short: string) => {
    const next = alpha.map((t) => t.short_name).filter((s) => (s === short ? !chosen.has(s) : chosen.has(s)));
    v.setView({ teams: next.length === 0 ? null : next });
  };
  const only = v.selected?.length === 1 ? v.byShort.get(v.selected[0] ?? "") : undefined;
  const label = v.selected === null || v.selected.length === 0 ? "All teams" : only ? only.name : `${String(v.selected.length)} teams`;

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`Teams: ${label}`}
        className={`ui-press flex h-10 items-center gap-2 rounded-full pr-3.5 pl-4 text-[14px] font-medium transition-colors duration-300 ${v.selected ? "bg-surface-3 text-ink" : "bg-nav text-ink-2 hover:text-ink"}`}
        onClick={() => {
          setOpen((o) => !o);
        }}
      >
        {only && <Shirt teamCode={only.code} size={20} className="-ml-1 h-auto w-5" />}
        {label}
        <svg aria-hidden="true" viewBox="0 0 12 12" className={`size-3 transition-transform duration-300 ${open ? "rotate-180" : ""}`}>
          <path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div id={menuId} className="ui-card absolute top-12 left-0 z-30 w-[280px] p-2 shadow-[0_16px_40px_rgb(0_0_0/0.5)]">
          <div className="flex items-center justify-between px-2.5 pt-1 pb-2">
            <span className="ui-caption">{v.selected ? `${String(v.selected.length)} selected` : "Showing all teams"}</span>
            <button
              type="button"
              disabled={v.selected === null}
              className="ui-press rounded-full px-2.5 py-1 text-[13px] font-medium text-accent transition-opacity duration-300 hover:bg-surface-hover disabled:opacity-35 disabled:hover:bg-transparent"
              onClick={() => {
                v.setView({ teams: null });
              }}
            >
              Clear
            </button>
          </div>
          <ul aria-label="Teams to show" className="max-h-[min(420px,60vh)] overflow-y-auto">
            {alpha.map((t) => {
              const on = chosen.has(t.short_name);
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    className="ui-press flex w-full items-center gap-3 rounded-[12px] px-2.5 py-2 text-left transition-colors duration-300 hover:bg-surface-hover"
                    onClick={() => {
                      toggle(t.short_name);
                    }}
                  >
                    <Shirt teamCode={t.code} size={24} className="h-auto w-6 shrink-0" />
                    <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{t.name}</span>
                    <span
                      aria-hidden="true"
                      className={`grid size-5 place-items-center rounded-full border-2 transition-colors duration-300 ${on ? "border-accent bg-accent" : "border-border-btn"}`}
                    >
                      {on && (
                        <svg viewBox="0 0 12 12" className="size-3 text-white">
                          <path d="M2.5 6.2l2.3 2.3L9.5 3.8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
