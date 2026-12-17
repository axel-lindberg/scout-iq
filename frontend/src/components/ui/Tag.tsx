import { LEVEL_NAME, type Level } from "../../lib/difficulty";

/** A small pill label (team, position, price...). */
export function Tag({ children, title }: { children: React.ReactNode; title?: string }) {
  return (
    <span className="ui-tag" title={title}>
      {children}
    </span>
  );
}

/** One fixture as a tag: "CHE (H)" plus its difficulty for the player's team (null if unknown). */
export interface FixtureTag {
  label: string;
  level: Level | null;
  hint: string | null;
}

/** Easy and hard fixtures keep Axel's difficulty fills (white text); medium ones are a plain tag. */
const LEVEL_STYLE: Record<Level, React.CSSProperties | undefined> = {
  1: { background: "var(--fdr-1)", color: "var(--fdr-1-ink)" },
  2: { background: "var(--fdr-2)", color: "var(--fdr-2-ink)" },
  3: undefined,
  4: { background: "var(--fdr-4)", color: "var(--fdr-4-ink)" },
  5: { background: "var(--fdr-5)", color: "var(--fdr-5-ink)" },
};

/** A gameweek's fixtures as tags coloured by difficulty; "Blank" when there are none. */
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
