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
      signInWithPassword: vi.fn(({ email, password }: { email: string; password: string }) => {
        if (password !== "right-password") return Promise.resolve({ error: { message: "Invalid login credentials" } });
        state.session = session(email);
        emit("SIGNED_IN");
        return Promise.resolve({ error: null });
      }),
      signUp: vi.fn(() => Promise.resolve({ data: { session: null }, error: null })),
      signInWithOAuth: vi.fn(() => Promise.resolve({ error: null })),
      resetPasswordForEmail: vi.fn(() => Promise.resolve({ error: null })),
      updateUser: vi.fn(() => Promise.resolve({ error: null })),
      signOut: vi.fn(() => {
        state.session = null;
        emit("SIGNED_OUT");
        return Promise.resolve({ error: null });
      }),
    },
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

describe("accounts", () => {
  it("keeps Predictions open but asks for an account on My team and Paths", async () => {
    mockApi(base);
    const { user } = renderApp("/");
    expect(await screen.findByRole("heading", { name: "Expected points" })).toBeInTheDocument();
    expect(within(screen.getByRole("banner")).getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in");

    await user.click(screen.getByRole("link", { name: "My team" }));
    expect(await screen.findByRole("heading", { name: "Sign in to use My team" })).toBeInTheDocument();
    expect(screen.queryByLabelText("FPL team ID")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Create an account" })).toHaveAttribute("href", "/sign-up?next=%2Fmy-team");

    await user.click(screen.getByRole("link", { name: "Paths" }));
    expect(await screen.findByRole("heading", { name: "Sign in to use Paths" })).toBeInTheDocument();
  });

  it("signs in with email and password and returns to the page that asked", async () => {
    mockApi(base);
    const { user, router } = renderApp("/sign-in?next=%2Fpaths");
    await user.type(await screen.findByLabelText("Email"), "fan@example.com");
    await user.type(screen.getByLabelText("Password"), "wrong");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Wrong email or password.");

    await user.clear(screen.getByLabelText("Password"));
    await user.type(screen.getByLabelText("Password"), "right-password");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/paths");
    });
    expect(screen.getByText("fan@example.com")).toBeInTheDocument();
  });

  it("never redirects to another site after sign-in", async () => {
    mockApi(base);
    signedIn();
    const { router } = renderApp("/sign-in?next=%2F%2Fevil.example.com");
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/my-team");
    });
  });

  it("starts Google sign-in, sign-up and password reset with the right return addresses", async () => {
    mockApi(base);
    const { user } = renderApp("/sign-up?next=%2Fpaths");
    await user.click(await screen.findByRole("button", { name: "Continue with Google" }));
    expect(fake.client.auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: { redirectTo: "http://localhost:3000/paths" },
    });
    await user.type(screen.getByLabelText("Email"), "new@example.com");
    await user.type(screen.getByLabelText("Password (at least 8 characters)"), "long-enough");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Check new@example.com for a link");
    expect(fake.client.auth.signUp).toHaveBeenCalledWith({
      email: "new@example.com",
      password: "long-enough",
      options: { emailRedirectTo: "http://localhost:3000/paths" },
    });

    await user.click(within(screen.getByRole("banner")).getByRole("link", { name: "Sign in" }));
    await user.click(await screen.findByRole("link", { name: "Forgot your password?" }));
    await user.type(await screen.findByLabelText("Email"), "new@example.com");
    await user.click(screen.getByRole("button", { name: "Send reset link" }));
    expect(await screen.findByRole("status")).toHaveTextContent("If new@example.com has an account");
    expect(fake.client.auth.resetPasswordForEmail).toHaveBeenCalledWith("new@example.com", {
      redirectTo: "http://localhost:3000/update-password",
    });
  });

  it("sends the token, saves the team ID to the account, and brings the team back after signing in again", async () => {
    const api = mockApi({ ...base, "POST /api/team/analyze": teamAnalysis() });
    signedIn();
    const { user } = renderApp("/my-team");
    await user.type(await screen.findByLabelText("FPL team ID"), "1234567");
    await user.click(screen.getByRole("button", { name: "Load team" }));
    expect(await screen.findByText("Sample XI")).toBeInTheDocument();
    expect(api.callsTo("/api/team/analyze")[0]?.headers.get("Authorization")).toBe("Bearer token-123");
    await waitFor(() => {
      expect(fake.state.upserts).toEqual([{ id: "user-1", fpl_team_id: 1234567 }]);
    });

    await user.click(screen.getByRole("button", { name: "Sign out" }));
    expect(await screen.findByRole("heading", { name: "Sign in to use My team" })).toBeInTheDocument();
    expect(window.localStorage.getItem("scout-iq.team")).toBeNull(); // nothing left for the next person
    expect(window.localStorage.getItem("scout-iq.teamId")).toBeNull();

    await user.click(within(screen.getByRole("banner")).getByRole("link", { name: "Sign in" }));
    await user.type(await screen.findByLabelText("Email"), "fan@example.com");
    await user.type(screen.getByLabelText("Password"), "right-password");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Sample XI")).toBeInTheDocument(); // loaded from the account
    const loads = api.callsTo("/api/team/analyze").filter((c) => (c.body as { team_id?: number }).team_id === 1234567);
    expect(loads).toHaveLength(2);
  });
});
