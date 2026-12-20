/** Accounts on: a fake Supabase client stands in for supabase-js (no network). */
import { act, screen, waitFor, within } from "@testing-library/react";
import { mockApi } from "../../test/mockApi";
import { predictions, status } from "../../test/fixtures";
import { renderApp } from "../../test/render";
import { playerOptions, teamAnalysis } from "../../test/teamFixtures";

type Listener = (event: string, session: unknown) => void;

const fake = vi.hoisted(() => {
  const listeners: Listener[] = [];
  const state = {
    session: null as null | { access_token: string; user: { id: string; email: string } },
    profile: null as null | { fpl_team_id: number | null },
    upserts: [] as unknown[],
  };
  const emit = (event: string) => {
    for (const l of listeners) l(event, state.session);
  };
  const session = (email: string) => ({ access_token: "token-123", user: { id: "user-1", email } });
  const client = {
    auth: {
      onAuthStateChange: (cb: Listener) => {
        listeners.push(cb);
        cb("INITIAL_SESSION", state.session);
        return { data: { subscription: { unsubscribe: () => undefined } } };
      },
      getSession: () => Promise.resolve({ data: { session: state.session } }),
      signInWithOAuth: vi.fn(() => Promise.resolve({ error: null })),
      signInWithIdToken: vi.fn(() => {
        state.session = session("fan@example.com");
        emit("SIGNED_IN");
        return Promise.resolve({ error: null });
      }),
      signOut: vi.fn(() => {
        state.session = null;
        emit("SIGNED_OUT");
        return Promise.resolve({ error: null });
      }),
    },
    rpc: vi.fn((name: string) => {
      if (name !== "delete_my_account") return Promise.resolve({ error: { message: "unknown function" } });
      state.profile = null;
      return Promise.resolve({ error: null });
    }),
    from: (table: string) => ({
      select: () => ({
        eq: () => ({ maybeSingle: () => Promise.resolve({ data: table === "profiles" ? state.profile : null, error: null }) }),
      }),
      upsert: (row: { fpl_team_id: number }) => {
        state.upserts.push(row);
        state.profile = { fpl_team_id: row.fpl_team_id };
        return Promise.resolve({ error: null });
      },
    }),
  };
  return { client, state, emit, session };
});

vi.mock("../../lib/supabase", () => ({ supabase: fake.client, authEnabled: true }));

const base = { "GET /api/status": status(), "GET /api/predictions": predictions(), "GET /api/players": playerOptions() };

function signedIn(email = "fan@example.com") {
  fake.state.session = fake.session(email);
  act(() => {
    fake.emit("INITIAL_SESSION");
  });
}

beforeEach(() => {
  window.localStorage.clear();
  fake.state.session = null;
  fake.state.profile = null;
  fake.state.upserts = [];
  vi.clearAllMocks();
  act(() => {
    fake.emit("INITIAL_SESSION");
  });
});

describe("accounts (Google only)", () => {
  it("keeps Predictions open but asks for an account on My team and Paths", async () => {
    mockApi(base);
    const { user } = renderApp("/");
    expect(await screen.findByRole("heading", { name: "Expected points" })).toBeInTheDocument();
    expect(within(screen.getByRole("banner")).getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in");

    await user.click(screen.getByRole("link", { name: "My team" }));
    expect(await screen.findByRole("heading", { name: "Sign in to use My team" })).toBeInTheDocument();
    expect(screen.queryByLabelText("FPL team ID")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();   // no email + password form

    await user.click(screen.getByRole("link", { name: "Paths" }));
    expect(await screen.findByRole("heading", { name: "Sign in to use Paths" })).toBeInTheDocument();
  });

  it("sends Google back to the page that asked", async () => {
    mockApi(base);
    const { user } = renderApp("/paths");
    await user.click(await screen.findByRole("button", { name: "Continue with Google" }));
    expect(fake.client.auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: { redirectTo: "http://localhost:3000/paths" },
    });
  });

  it("the sign-in page sends Google back to its next page", async () => {
    mockApi(base);
    const { user } = renderApp("/sign-in?next=%2Ffixtures");
    await user.click(await screen.findByRole("button", { name: "Continue with Google" }));
    expect(fake.client.auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: { redirectTo: "http://localhost:3000/fixtures" },
    });
  });

  it("never redirects to another site after sign-in", async () => {
    mockApi(base);
    signedIn();
    const { router } = renderApp("/sign-in?next=%2F%2Fevil.example.com");
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/my-team");
    });
  });

  it("sends the token, saves the team ID to the account, and brings the team back after signing in again", async () => {
    const api = mockApi({ ...base, "POST /api/team/analyze": teamAnalysis() });
    signedIn();
    const { user } = renderApp("/my-team");
    expect(await screen.findByText("fan@example.com")).toBeInTheDocument();
    await user.type(await screen.findByLabelText("FPL team ID"), "1234567");
    await user.click(screen.getByRole("button", { name: "Load team" }));
    expect(await screen.findByText("Sample XI")).toBeInTheDocument();
    expect(api.callsTo("/api/team/analyze")[0]?.headers.get("Authorization")).toBe("Bearer token-123");
    await waitFor(() => {
      expect(fake.state.upserts).toEqual([{ id: "user-1", fpl_team_id: 1234567 }]);
    });

    window.localStorage.setItem("scout-iq.paths", "{}"); // a Paths tree built on this squad
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    expect(await screen.findByRole("heading", { name: "Sign in to use My team" })).toBeInTheDocument();
    expect(window.localStorage.getItem("scout-iq.team")).toBeNull(); // nothing left for the next person
    expect(window.localStorage.getItem("scout-iq.teamId")).toBeNull();
    expect(window.localStorage.getItem("scout-iq.paths")).toBeNull();

    // Back from Google, signed in again: the team comes from the account.
    fake.state.session = fake.session("fan@example.com");
    act(() => {
      fake.emit("SIGNED_IN");
    });
    expect(await screen.findByText("Sample XI")).toBeInTheDocument();
    const loads = api.callsTo("/api/team/analyze").filter((c) => (c.body as { team_id?: number }).team_id === 1234567);
    expect(loads).toHaveLength(2);
  });

  it("shows the account and deletes it after a confirmation", async () => {
    mockApi(base);
    fake.state.profile = { fpl_team_id: 1234567 };
    signedIn();
    const { user, router } = renderApp("/");
    await user.click(await screen.findByRole("link", { name: "fan@example.com" }));
    expect(await screen.findByRole("heading", { name: "Your account" })).toBeInTheDocument();
    expect(await screen.findByText("1234567")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Delete account…" }));
    await user.click(screen.getByRole("button", { name: "Keep it" }));
    expect(fake.client.rpc).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Delete account…" }));
    await user.click(screen.getByRole("button", { name: "Yes, delete it" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
    expect(fake.client.rpc).toHaveBeenCalledWith("delete_my_account");
    expect(fake.client.auth.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(within(screen.getByRole("banner")).getByRole("link", { name: "Sign in" })).toBeInTheDocument();
  });

  it("signing out from the account page goes home, not to sign-in", async () => {
    mockApi(base);
    signedIn();
    const { user, router } = renderApp("/account");
    await user.click(await within(screen.getByRole("main")).findByRole("button", { name: "Sign out" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
  });
});

describe("Google's own sign-in button", () => {
  type Callback = (r: { credential?: string }) => void;
  let init: { client_id: string; nonce?: string; callback: Callback } | null = null;
  const renderButton = vi.fn((el: HTMLElement) => {
    const b = document.createElement("button");
    b.textContent = "Google's button";
    el.appendChild(b);
  });

  beforeEach(() => {
    init = null;
    vi.stubEnv("VITE_GOOGLE_CLIENT_ID", "client-1.apps.googleusercontent.com");
    vi.stubEnv("VITE_GOOGLE_ORIGINS", `https://example.org, ${window.location.origin}`);
    window.google = {
      accounts: {
        id: {
          initialize: (c) => {
            init = c;
          },
          renderButton,
        },
      },
    };
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    delete window.google;
  });

  it("signs in with Google's token and the matching nonce, without leaving the page", async () => {
    mockApi({ ...base, "POST /api/team/analyze": teamAnalysis() });
    const { router } = renderApp("/my-team");
    expect(await screen.findByRole("button", { name: "Google's button" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Continue with Google" })).not.toBeInTheDocument();
    const config = init as unknown as { client_id: string; nonce: string; callback: Callback };
    expect(config.client_id).toBe("client-1.apps.googleusercontent.com");

    act(() => {
      config.callback({ credential: "id-token-1" });
    });
    await waitFor(() => {
      expect(fake.client.auth.signInWithIdToken).toHaveBeenCalled();
    });
    const arg = (fake.client.auth.signInWithIdToken.mock.calls[0] as unknown as [{ token: string; nonce: string }])[0];
    expect(arg.token).toBe("id-token-1");
    // Google got the SHA-256 of the nonce Supabase checks against
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(arg.nonce));
    const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
    expect(config.nonce).toBe(hex);
    expect(fake.client.auth.signInWithOAuth).not.toHaveBeenCalled();
    expect(router.state.location.pathname).toBe("/my-team"); // signed in where it was
    await waitFor(() => {
      expect(screen.queryByRole("heading", { name: "Sign in to use My team" })).not.toBeInTheDocument();
    });
  });

  it("falls back to the redirect if Google's script can't load", async () => {
    delete window.google;
    mockApi(base);
    renderApp("/sign-in");
    expect(await screen.findByText("Loading Google sign-in…")).toBeInTheDocument();
    const script = document.head.querySelector<HTMLScriptElement>('script[src="https://accounts.google.com/gsi/client"]');
    expect(script).not.toBeNull();
    act(() => {
      script?.dispatchEvent(new Event("error"));
    });
    expect(await screen.findByRole("button", { name: "Continue with Google" })).toBeInTheDocument();
    script?.remove();
  });

  it("keeps the redirect on sites Google's button isn't set up for", async () => {
    vi.stubEnv("VITE_GOOGLE_ORIGINS", "https://example.org");
    mockApi(base);
    renderApp("/sign-in");
    expect(await screen.findByRole("button", { name: "Continue with Google" })).toBeInTheDocument();
    expect(renderButton).not.toHaveBeenCalled();
  });
});
