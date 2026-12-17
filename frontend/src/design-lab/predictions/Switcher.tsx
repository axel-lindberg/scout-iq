import { VARIANTS, type VariantId } from "./variants";

/** Dev-only floating pill: swaps the Predictions page between the original and the design variants. */
export type Background = "charcoal" | "black";

export function Switcher({
  current,
  onChange,
  background,
  onBackground,
}: {
  current: VariantId;
  onChange: (v: VariantId) => void;
  background: Background;
  onBackground: (b: Background) => void;
}) {
  return (
    <nav aria-label="Design variant (dev only)" className="lab-switcher">
      <span className="lab-switcher__label" aria-hidden="true">
        Design
      </span>
      {VARIANTS.map((v) => (
        <button
          key={v.id}
          type="button"
          aria-pressed={current === v.id}
          title={v.idea}
          onClick={() => {
            onChange(v.id);
          }}
        >
          {v.short}
        </button>
      ))}
      {current !== "original" && (
        <>
          <span className="lab-switcher__sep" aria-hidden="true" />
          {(["charcoal", "black"] as const).map((b) => (
            <button
              key={b}
              type="button"
              aria-pressed={background === b}
              title={`${b === "black" ? "Pure black" : "Charcoal"} background`}
              onClick={() => {
                onBackground(b);
              }}
            >
              {b === "black" ? "Black" : "Grey"}
            </button>
          ))}
        </>
      )}
    </nav>
  );
}
