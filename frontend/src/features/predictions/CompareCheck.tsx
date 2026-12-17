import type { Player } from "../../api/endpoints";
import type { PredictionsState } from "./usePredictionsState";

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
