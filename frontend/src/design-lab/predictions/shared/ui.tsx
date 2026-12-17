/**
 * Base components of the lab style, shared by every variant: the parts the real design system
 * would keep (segmented nav, tags, section header, filters, model stats, chat card).
 */
import { useId } from "react";
import type { Player } from "../../../api/endpoints";
import { ChatPanel } from "../../../features/chat/ChatPanel";
import { POSITIONS } from "../../../features/predictions/filterValues";
import { LEVEL_NAME, type Level } from "../../../lib/difficulty";
import type { FixtureTag } from "./data";
import { HORIZON, type PredictionsState } from "./usePredictionsState";

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="ui-seg">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => {
            onChange(o.value);
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Tag({ children, title }: { children: React.ReactNode; title?: string }) {
  return (
    <span className="ui-tag" title={title}>
      {children}
    </span>
  );
}

/** Easy/hard fixtures keep Axel's difficulty fills (white text); medium ones are a plain tag. */
const LEVEL_STYLE: Record<Level, React.CSSProperties | undefined> = {
  1: { background: "var(--fdr-1)", color: "var(--fdr-1-ink)" },
  2: { background: "var(--fdr-2)", color: "var(--fdr-2-ink)" },
  3: undefined,
  4: { background: "var(--fdr-4)", color: "var(--fdr-4-ink)" },
  5: { background: "var(--fdr-5)", color: "var(--fdr-5-ink)" },
};

export function FixtureTags({ tags, blank = "Blank" }: { tags: readonly FixtureTag[]; blank?: string }) {
  if (tags.length === 0) return <Tag>{blank}</Tag>;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {tags.map((t, i) => (
        <span key={i} className="ui-tag" style={t.level ? LEVEL_STYLE[t.level] : undefined} title={t.hint ?? undefined}>
          {t.label}
          {t.level && <span className="sr-only">, {LEVEL_NAME[t.level].toLowerCase()}</span>}
        </span>
      ))}
    </span>
  );
}

export function PlayerTags({ p }: { p: Player }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Tag>{p.team}</Tag>
      <Tag>{p.position}</Tag>
    </span>
  );
}

export function SectionHead({ title, count, id, children }: { title: string; count?: string; id?: string; children?: React.ReactNode }) {
  return (
    <div className="ui-section-head flex-wrap">
      <h2 id={id} className="ui-h2">
        {title}
      </h2>
      <div className="flex items-center gap-4">
        {children}
        {count && <span className="ui-count">{count}</span>}
      </div>
    </div>
  );
}

export function FilterBar({ s, className = "" }: { s: PredictionsState; className?: string }) {
  const id = useId();
  return (
    <div role="group" aria-label="Filters" className={`flex flex-wrap items-center gap-3 ${className}`}>
      <Segmented
        label="Position"
        value={s.filters.position}
        options={[{ value: "", label: "All" }, ...POSITIONS.map((p): { value: string; label: string } => ({ value: p, label: p }))]}
        onChange={(position) => {
          s.setFilter({ position });
        }}
      />
      <Segmented
        label="Rank by"
        value={s.filters.rankBy}
        options={[
          { value: "next", label: "Next GW" },
          { value: "horizon", label: `Next ${HORIZON}` },
        ]}
        onChange={(rankBy) => {
          s.setFilter({ rankBy });
        }}
      />
      <label htmlFor={`${id}-price`} className="sr-only">
        Max £m
      </label>
      <input
        id={`${id}-price`}
        className="ui-input ui-num w-[116px]"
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
        className="ui-input w-[116px]"
        type="text"
        autoComplete="off"
        placeholder="Team"
        value={s.filters.team}
        onChange={(e) => {
          s.setFilter({ team: e.target.value });
        }}
      />
      <span className="ui-caption" aria-live="polite">
        {s.updating ? "Updating…" : ""}
      </span>
    </div>
  );
}

/**
 * The compare tick: a 20px circle inside a 44px target (Apple's minimum), so a near miss still
 * counts. The whole target highlights on hover and press.
 */
export function CompareCheck({ p, s }: { p: Player; s: PredictionsState }) {
  const checked = s.isSelected(p.full_name);
  return (
    <label className="ui-check-hit">
      <input
        type="checkbox"
        className="ui-check"
        aria-label={`Select ${p.name} to compare`}
        checked={checked}
        disabled={!checked && s.selectionFull}
        onChange={(e) => {
          s.toggle(p.full_name, e.target.checked);
        }}
      />
    </label>
  );
}

export function Chat({ className = "" }: { className?: string }) {
  return (
    <div className={`ui-chat ${className}`}>
      <ChatPanel />
    </div>
  );
}

export function Status({ s, children }: { s: PredictionsState; children: React.ReactNode }) {
  if (s.isPending) return <p className="py-20 text-center text-[15px] text-(--text-3)">Loading predictions…</p>;
  if (s.error)
    return (
      <p role="alert" className="py-20 text-center text-[15px] text-bad">
        Couldn't load predictions: {s.error.message}{" "}
        <button type="button" className="ui-btn-2 ml-3" onClick={() => void s.refetch()}>
          Retry
        </button>
      </p>
    );
  if (s.players.length === 0) return <p className="py-20 text-center text-[15px] text-(--text-3)">No players match these filters.</p>;
  return <div className={s.isPlaceholderData ? "opacity-50 transition-opacity duration-300" : "transition-opacity duration-300"}>{children}</div>;
}
