import { VARIANTS, type VariantId } from "./variants";

/** Dev-only floating pill: swaps the Predictions page between the original and the design variants. */
export function Switcher({ current, onChange }: { current: VariantId; onChange: (v: VariantId) => void }) {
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
    </nav>
  );
}
