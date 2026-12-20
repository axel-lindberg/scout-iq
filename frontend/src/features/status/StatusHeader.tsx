import { Link, NavLink } from "react-router";
import { useStatus } from "../../api/queries";
import { AccountLink } from "../auth/AuthPages";
import { formatKickoff } from "../../lib/format";

const PAGES = [
  { to: "/", label: "Predictions" },
  { to: "/my-team", label: "My team" },
  { to: "/paths", label: "Paths" },
  { to: "/fixtures", label: "Fixtures" },
];

export function StatusHeader() {
  const { data, error, isPending } = useStatus();
  return (
    <header className="border-b border-divider bg-bg">
      <div className="mx-auto flex max-w-[calc(var(--page-max)+2*var(--page-pad))] flex-wrap items-center gap-x-5 gap-y-2 px-(--page-pad) py-3.5">
        <h1 className="text-[26px] leading-none font-semibold tracking-[-0.02em]">
          <Link to="/" className="rounded-sm">
            Scout<span className="font-bold tracking-[-0.01em] text-accent">IQ</span>
          </Link>
        </h1>
        <nav aria-label="Pages" className="flex gap-0.5 rounded-full bg-nav p-1 text-[14px]">
          {PAGES.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              end
              className={({ isActive }) =>
                `rounded-full px-3.5 py-1.5 font-medium transition-colors duration-300 ${isActive ? "bg-surface-3 text-ink" : "text-ink-2 hover:text-ink"}`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
        {isPending && <p className="text-sm text-muted">Loading…</p>}
        {error && (
          <p role="alert" className="text-sm">
            <span className="font-semibold text-bad">Couldn't reach the server</span> <span className="text-muted">{error.message}</span>
          </p>
        )}
        {data && (
          <>
            <p className="text-[17px] font-semibold tracking-[-0.01em]">
              {data.season} · Gameweek {data.gameweek}
            </p>
            <p className="text-[13px] text-muted">
              <span title={data.updated_at ? `Predictions made ${formatKickoff(data.updated_at)}` : undefined}>
                Updated after GW {data.data_through_gw}
              </span>{" "}
              · first kickoff{" "}
              <time dateTime={data.first_kickoff}>{formatKickoff(data.first_kickoff)}</time>
            </p>
          </>
        )}
        <div className="ml-auto">
          <AccountLink />
        </div>
      </div>
    </header>
  );
}
