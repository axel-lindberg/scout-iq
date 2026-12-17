import { Outlet } from "react-router";
import { StatusHeader } from "../features/status/StatusHeader";

/** Shared page frame: header with season status, then the current page. */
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
    </div>
  );
}
