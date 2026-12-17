/** Section header row: title left, actions and a muted count right, a divider underneath. */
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
