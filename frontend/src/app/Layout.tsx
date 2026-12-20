import { Link, Outlet } from "react-router";
import { StatusHeader } from "../features/status/StatusHeader";

/** Shared page frame: header with season status, the current page, then the footer. */
export function Layout() {
  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only z-50 rounded-full bg-accent-fill px-4 py-2 font-semibold text-on-accent focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <StatusHeader />
      <main id="main" tabIndex={-1} className="mx-auto max-w-[calc(var(--page-max)+2*var(--page-pad))] px-(--page-pad) py-5 outline-none">
        <Outlet />
      </main>
      <footer className="mx-auto flex max-w-[calc(var(--page-max)+2*var(--page-pad))] flex-wrap gap-x-4 gap-y-1 border-t border-divider px-(--page-pad) py-5 text-[12px] text-muted">
        <p>Not affiliated with or endorsed by the Premier League or Fantasy Premier League.</p>
        <Link to="/privacy" className="hover:text-ink">
          Privacy
        </Link>
      </footer>
    </div>
  );
}
