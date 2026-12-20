/**
 * The signed-in user, as a tiny store over supabase.auth (one listener for the whole app).
 *   "off"        built without Supabase: no accounts, every page open
 *   "loading"    reading the saved session (or finishing a sign-in redirect)
 *   "signed-out" / "signed-in"
 */
import type { Session } from "@supabase/supabase-js";
import { useSyncExternalStore } from "react";
import { supabase } from "../../lib/supabase";
import { clearPaths } from "../../lib/pathStore";
import { rememberTeamId, saveTeam } from "../../lib/teamStore";

export type AuthState =
  | { status: "off"; session: null }
  | { status: "loading"; session: null }
  | { status: "signed-out"; session: null }
  | { status: "signed-in"; session: Session };

let state: AuthState = supabase ? { status: "loading", session: null } : { status: "off", session: null };
const listeners = new Set<() => void>();
let started = false;

function set(next: AuthState) {
  state = next;
  for (const l of listeners) l();
}

function start() {
  if (started || !supabase) return;
  started = true;
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT") {
      // A shared computer shouldn't show the last person's squad or plans: the account brings the
      // team back (Paths are a scratchpad in this browser only, so they go for good).
      saveTeam(null);
      rememberTeamId("");
      clearPaths();
    }
    set(session ? { status: "signed-in", session } : { status: "signed-out", session: null });
  });
}

function subscribe(onChange: () => void) {
  start();
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

export function useAuth(): AuthState {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

/** The current access token for API calls (refreshed by supabase-js when needed), or null. */
export async function accessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

/** Where to send someone after signing in: a path inside the app, never another site. */
export function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/my-team";
}
