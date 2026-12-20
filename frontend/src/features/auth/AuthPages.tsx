/**
 * Accounts: Google sign-in only, with supabase-js (the first sign-in creates the account). Email +
 * password would need an email service for confirmations and resets, so it's off by Axel's choice.
 * My team and Paths need an account (RequireAuth); everything else stays open.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router";
import { useProfile } from "./profile";
import { googleClientId, loadGoogleId, makeNonce } from "../../lib/googleSignIn";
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

/**
 * "Continue with Google". On the origins Google's own button is set up for (lib/googleSignIn.ts) it's
 * that button: a Google window, then the ID token goes to Supabase and this page is signed in where it
 * is. Elsewhere (Vercel previews), or if Google's script won't load, the redirect: leave for Google
 * via Supabase and come back to `next`, signed in.
 */
function GoogleButton({ next }: { next: string }) {
  const clientId = googleClientId();
  const [failed, setFailed] = useState(false);
  if (clientId && !failed)
    return (
      <GoogleIdButton
        clientId={clientId}
        onUnavailable={() => {
          setFailed(true);
        }}
      />
    );
  return <RedirectButton next={next} />;
}

/** Google's button (drawn by Google in its iframe); signing in updates useAuth, so the page moves on by itself. */
function GoogleIdButton({ clientId, onUnavailable }: { clientId: string; onUnavailable: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const unavailable = useRef(onUnavailable);
  useEffect(() => {
    unavailable.current = onUnavailable;
  });
  useEffect(() => {
    let live = true;
    void Promise.all([loadGoogleId(), makeNonce()])
      .then(([gid, nonce]) => {
        const el = box.current;
        if (!live || !el || !supabase) return;
        const client = supabase;
        gid.initialize({
          client_id: clientId,
          nonce: nonce.hashed,
          ux_mode: "popup",
          use_fedcm_for_button: true,
          auto_select: false,
          callback: ({ credential }) => {
            if (!credential) {
              setError("Google didn't return a sign-in.");
              return;
            }
            setError(null);
            void client.auth
              .signInWithIdToken({ provider: "google", token: credential, nonce: nonce.raw })
              .then(({ error: e }) => {
                if (e && live) setError(e.message);
              });
          },
        });
        gid.renderButton(el, {
          type: "standard",
          theme: "filled_black",
          size: "large",
          text: "continue_with",
          shape: "pill",
          logo_alignment: "center",
          width: Math.min(400, Math.max(200, Math.floor(el.getBoundingClientRect().width))),
        });
        setReady(true);
      })
      .catch(() => {
        if (live) unavailable.current();
      });
    return () => {
      live = false;
    };
  }, [clientId]);
  return (
    <>
      {/* Google draws its button into this box: no React children inside it */}
      <div ref={box} className={`flex w-full justify-center ${ready ? "min-h-11" : ""}`} />
      {!ready && (
        <p role="status" className="flex min-h-11 items-center justify-center text-[13px] text-muted">
          Loading Google sign-in…
        </p>
      )}
      {error && (
        <p role="alert" className="text-[14px] text-bad">
          Couldn&apos;t sign in with Google: {error}
        </p>
      )}
    </>
  );
}

/** The redirect flow: leaves for Google (via the Supabase project's address) and comes back to `next`. */
function RedirectButton({ next }: { next: string }) {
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
      <Link to="/account" className="max-w-[22ch] truncate text-muted hover:text-ink" title={`Your account (${auth.session.user.email ?? ""})`}>
        {auth.session.user.email}
      </Link>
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

/** The signed-in account: what's stored, sign out, and delete everything. */
export function AccountPage() {
  const auth = useAuth();
  const profile = useProfile();
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false); // signing out or deleted: go home, not to sign-in
  const [error, setError] = useState<string | null>(null);
  if (auth.status === "off") return <Navigate to="/" replace />;
  if (auth.status === "loading")
    return (
      <p role="status" className="pt-6 text-[14px] text-muted">
        Checking your sign-in…
      </p>
    );
  if (auth.status === "signed-out") return <Navigate to={leaving ? "/" : "/sign-in?next=%2Faccount"} replace />;

  const deleteAccount = async () => {
    if (!supabase) return;
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.rpc("delete_my_account");
    if (e) {
      setError(`Couldn't delete the account: ${e.message}`);
      setBusy(false);
      return;
    }
    setLeaving(true);
    await supabase.auth.signOut({ scope: "local" }); // the account is gone: just forget the session here
    void navigate("/", { replace: true });
  };

  const teamId = profile.data?.fpl_team_id ?? null;
  return (
    <Shell title="Your account">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[14px]">
        <dt className="text-muted">Google account</dt>
        <dd className="truncate">{auth.session.user.email}</dd>
        <dt className="text-muted">FPL team ID</dt>
        <dd className="ui-num">{teamId ?? "none saved yet"}</dd>
      </dl>
      <button
        type="button"
        className="ui-btn-2 w-full"
        onClick={() => {
          setLeaving(true);
          void supabase?.auth.signOut();
        }}
      >
        Sign out
      </button>
      <div className="mt-2 border-t border-divider pt-5">
        <h3 className="text-[15px] font-semibold">Delete account</h3>
        <p className="mt-1 text-[13px] leading-[1.5] text-muted">
          Deletes your account, saved FPL team ID and usage records for good. Your team stays on FPL; you can sign up again
          any time.
        </p>
        {!confirming ? (
          <button
            type="button"
            className="ui-btn-2 mt-3 w-full text-bad"
            onClick={() => {
              setConfirming(true);
            }}
          >
            Delete account…
          </button>
        ) : (
          <div role="group" aria-label="Confirm deleting your account" className="mt-3 flex flex-col gap-2">
            <p className="text-[14px] font-medium">Delete your account and everything saved with it?</p>
            <div className="flex gap-2">
              <button type="button" className="ui-btn flex-1 bg-bad" disabled={busy} onClick={() => void deleteAccount()}>
                {busy ? "Deleting…" : "Yes, delete it"}
              </button>
              <button
                type="button"
                className="ui-btn-2 flex-1"
                disabled={busy}
                onClick={() => {
                  setConfirming(false);
                }}
              >
                Keep it
              </button>
            </div>
          </div>
        )}
        {error && (
          <p role="alert" className="mt-2 text-[14px] text-bad">
            {error}
          </p>
        )}
      </div>
    </Shell>
  );
}
