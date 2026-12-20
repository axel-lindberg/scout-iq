/**
 * Accounts: Google sign-in only, with supabase-js (the first sign-in creates the account). Email +
 * password would need an email service for confirmations and resets, so it's off by Axel's choice.
 * My team and Paths need an account (RequireAuth); everything else stays open.
 */
import { useState, type ReactNode } from "react";
import { Link, Navigate, useLocation, useSearchParams } from "react-router";
import { supabase } from "../../lib/supabase";
import { safeNext, useAuth } from "./session";

const origin = () => window.location.origin;

function Shell({ title, children, lead }: { title: string; lead?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-[420px] pt-6 pb-16 sm:pt-10">
      <section aria-labelledby="auth-h" className="ui-card p-6 sm:p-8">
        <h2 id="auth-h" className="ui-h2">
          {title}
        </h2>
        {lead && <p className="mt-2 text-[14px] leading-[1.5] text-muted">{lead}</p>}
        <div className="mt-6 flex flex-col gap-4">{children}</div>
      </section>
    </div>
  );
}

/** "Continue with Google": leaves for Google and comes back to `next`, signed in. */
function GoogleButton({ next }: { next: string }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button
        type="button"
        className="ui-btn w-full"
        disabled={busy}
        onClick={() => {
          if (!supabase) return;
          setError(null);
          setBusy(true);
          void supabase.auth
            .signInWithOAuth({ provider: "google", options: { redirectTo: origin() + next } })
            .then(({ error: e }) => {
              if (e) {
                setError(e.message);
                setBusy(false);
              }
            });
        }}
      >
        {busy ? "Opening Google…" : "Continue with Google"}
      </button>
      {error && (
        <p role="alert" className="text-[14px] text-bad">
          Couldn&apos;t start Google sign-in: {error}
        </p>
      )}
    </>
  );
}

function Fineprint() {
  return (
    <p className="text-[13px] leading-[1.5] text-muted">
      Free. A new account stores your Google email and FPL team ID, nothing else; see the{" "}
      <Link to="/privacy" className="text-accent hover:underline">
        privacy policy
      </Link>
      .
    </p>
  );
}

export function SignInPage() {
  const auth = useAuth();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  if (auth.status === "off") return <Navigate to="/" replace />;
  if (auth.status === "signed-in") return <Navigate to={next} replace />;
  return (
    <Shell title="Sign in" lead="My team, the planner and Paths need an account, so your team is saved for you.">
      <GoogleButton next={next} />
      <Fineprint />
    </Shell>
  );
}

/** Pages that need an account. Without Supabase configured (local development) they're open. */
export function RequireAuth({ page, children }: { page: string; children: ReactNode }) {
  const auth = useAuth();
  const location = useLocation();
  if (auth.status === "off" || auth.status === "signed-in") return <>{children}</>;
  if (auth.status === "loading")
    return (
      <p role="status" className="pt-6 text-[14px] text-muted">
        Checking your sign-in…
      </p>
    );
  return (
    <Shell title={`Sign in to use ${page}`} lead="Your FPL team ID is saved to your account, so your team is there next time, on any device.">
      <GoogleButton next={location.pathname + location.search} />
      <Fineprint />
      <p className="text-[13px] text-muted">Predictions, Compare and Fixtures work without an account.</p>
    </Shell>
  );
}

/** The header's account control: Sign in, or the signed-in email and Sign out. */
export function AccountLink() {
  const auth = useAuth();
  if (auth.status === "off" || auth.status === "loading") return null;
  if (auth.status === "signed-out")
    return (
      <Link to="/sign-in" className="ui-btn-2 min-h-9 px-4 text-[13px]">
        Sign in
      </Link>
    );
  return (
    <div className="flex items-center gap-3 text-[13px]">
      <span className="max-w-[22ch] truncate text-muted" title={auth.session.user.email}>
        {auth.session.user.email}
      </span>
      <button
        type="button"
        className="ui-btn-2 min-h-9 px-4 text-[13px]"
        onClick={() => {
          void supabase?.auth.signOut();
        }}
      >
        Sign out
      </button>
    </div>
  );
}
