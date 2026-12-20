/**
 * Accounts: sign in, create an account, reset a password, all with supabase-js (email + password
 * or Google). My team and Paths need an account (RequireAuth); everything else stays open.
 */
import { useId, useState, type ReactNode } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router";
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

function Field(props: {
  label: string;
  type: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  minLength?: number;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="ui-caption">
        {props.label}
      </label>
      <input
        id={id}
        className="ui-input w-full"
        type={props.type}
        required
        minLength={props.minLength}
        autoComplete={props.autoComplete}
        value={props.value}
        onChange={(e) => {
          props.onChange(e.target.value);
        }}
      />
    </div>
  );
}

function Message({ error, info }: { error?: string | null; info?: string | null }) {
  if (error)
    return (
      <p role="alert" className="text-[14px] text-bad">
        {error}
      </p>
    );
  if (info)
    return (
      <p role="status" className="text-[14px] text-ink-2">
        {info}
      </p>
    );
  return null;
}

function GoogleButton({ next }: { next: string }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className="ui-btn-2 w-full"
        onClick={() => {
          if (!supabase) return;
          setError(null);
          void supabase.auth
            .signInWithOAuth({ provider: "google", options: { redirectTo: origin() + next } })
            .then(({ error: e }) => {
              if (e) setError(e.message);
            });
        }}
      >
        Continue with Google
      </button>
      <Message error={error} />
      <p className="text-center text-[13px] text-muted" aria-hidden="true">
        or
      </p>
    </>
  );
}

function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const run = (fn: () => Promise<{ error?: string | null; info?: string | null }>) => (e: { preventDefault: () => void }) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    void fn()
      .then((r) => {
        setError(r.error ?? null);
        setInfo(r.info ?? null);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
      })
      .finally(() => {
        setBusy(false);
      });
  };
  return { busy, error, info, run };
}

export function SignInPage() {
  const auth = useAuth();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { busy, error, run } = useSubmit();
  if (auth.status === "off") return <Navigate to="/" replace />;
  if (auth.status === "signed-in") return <Navigate to={next} replace />;
  const q = params.get("next") ? `?next=${encodeURIComponent(next)}` : "";
  return (
    <Shell title="Sign in" lead="My team, the planner and Paths need an account, so your team is saved for you.">
      <GoogleButton next={next} />
      <form
        className="flex flex-col gap-4"
        onSubmit={run(async () => {
          if (!supabase) return {};
          const { error: e } = await supabase.auth.signInWithPassword({ email, password });
          return { error: e ? (e.message === "Invalid login credentials" ? "Wrong email or password." : e.message) : null };
        })}
      >
        <Field label="Email" type="email" autoComplete="email" value={email} onChange={setEmail} />
        <Field label="Password" type="password" autoComplete="current-password" value={password} onChange={setPassword} />
        <Message error={error} />
        <button type="submit" className="ui-btn w-full" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
      <p className="flex flex-wrap justify-between gap-2 text-[14px]">
        <Link to={`/sign-up${q}`} className="text-accent hover:underline">
          Create an account
        </Link>
        <Link to="/reset-password" className="text-muted hover:text-ink">
          Forgot your password?
        </Link>
      </p>
    </Shell>
  );
}

export function SignUpPage() {
  const auth = useAuth();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { busy, error, info, run } = useSubmit();
  if (auth.status === "off") return <Navigate to="/" replace />;
  if (auth.status === "signed-in") return <Navigate to={next} replace />;
  return (
    <Shell
      title="Create an account"
      lead={
        <>
          Free. Stores your email and FPL team ID, nothing else; see the <Link to="/privacy" className="text-accent hover:underline">privacy policy</Link>.
        </>
      }
    >
      <GoogleButton next={next} />
      <form
        className="flex flex-col gap-4"
        onSubmit={run(async () => {
          if (!supabase) return {};
          const { data, error: e } = await supabase.auth.signUp({
            email,
            password,
            options: { emailRedirectTo: origin() + next },
          });
          if (e) return { error: e.message };
          // With email confirmation on (the default) there's no session until the link is clicked.
          return data.session ? {} : { info: `Check ${email} for a link to confirm your account.` };
        })}
      >
        <Field label="Email" type="email" autoComplete="email" value={email} onChange={setEmail} />
        <Field label="Password (at least 8 characters)" type="password" autoComplete="new-password" minLength={8} value={password} onChange={setPassword} />
        <Message error={error} info={info} />
        <button type="submit" className="ui-btn w-full" disabled={busy}>
          {busy ? "Creating…" : "Create account"}
        </button>
      </form>
      <p className="text-[14px]">
        Have an account?{" "}
        <Link to={`/sign-in${params.get("next") ? `?next=${encodeURIComponent(next)}` : ""}`} className="text-accent hover:underline">
          Sign in
        </Link>
      </p>
    </Shell>
  );
}

export function ResetPasswordPage() {
  const auth = useAuth();
  const [email, setEmail] = useState("");
  const { busy, error, info, run } = useSubmit();
  if (auth.status === "off") return <Navigate to="/" replace />;
  return (
    <Shell title="Reset your password" lead="We'll email you a link to choose a new one.">
      <form
        className="flex flex-col gap-4"
        onSubmit={run(async () => {
          if (!supabase) return {};
          const { error: e } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin()}/update-password` });
          // Same answer whether or not the address has an account, so the form can't be used to find accounts.
          return e ? { error: e.message } : { info: `If ${email} has an account, a reset link is on its way.` };
        })}
      >
        <Field label="Email" type="email" autoComplete="email" value={email} onChange={setEmail} />
        <Message error={error} info={info} />
        <button type="submit" className="ui-btn w-full" disabled={busy}>
          {busy ? "Sending…" : "Send reset link"}
        </button>
      </form>
      <p className="text-[14px]">
        <Link to="/sign-in" className="text-accent hover:underline">
          Back to sign in
        </Link>
      </p>
    </Shell>
  );
}

/** Where the reset email's link lands: supabase-js has signed the user in from the link's code. */
export function UpdatePasswordPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const { busy, error, run } = useSubmit();
  if (auth.status === "off") return <Navigate to="/" replace />;
  if (auth.status === "loading") return <Shell title="Choose a new password" lead="Checking your link…">{null}</Shell>;
  if (auth.status === "signed-out")
    return (
      <Shell title="Choose a new password" lead="This link has expired or was already used.">
        <Link to="/reset-password" className="ui-btn w-full text-center">
          Send a new link
        </Link>
      </Shell>
    );
  return (
    <Shell title="Choose a new password">
      <form
        className="flex flex-col gap-4"
        onSubmit={run(async () => {
          if (!supabase) return {};
          const { error: e } = await supabase.auth.updateUser({ password });
          if (e) return { error: e.message };
          void navigate("/my-team", { replace: true });
          return {};
        })}
      >
        <Field label="New password (at least 8 characters)" type="password" autoComplete="new-password" minLength={8} value={password} onChange={setPassword} />
        <Message error={error} />
        <button type="submit" className="ui-btn w-full" disabled={busy}>
          {busy ? "Saving…" : "Save password"}
        </button>
      </form>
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
  const next = encodeURIComponent(location.pathname + location.search);
  return (
    <Shell title={`Sign in to use ${page}`} lead="It's free. Your FPL team ID is saved to your account, so your team is there next time, on any device.">
      <Link to={`/sign-in?next=${next}`} className="ui-btn w-full text-center">
        Sign in
      </Link>
      <Link to={`/sign-up?next=${next}`} className="ui-btn-2 w-full text-center">
        Create an account
      </Link>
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
