import { PathsPanel } from "../features/paths/PathsPanel";

/** Plan transfer paths gameweek by gameweek as a tree and compare their totals. */
export function PathsPage() {
  return (
    <div className="pt-1 pb-16 sm:pt-3">
      <PathsPanel />
    </div>
  );
}
