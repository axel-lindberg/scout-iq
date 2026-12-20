/**
 * The Supabase client for sign-in and profiles, or null when the app is built without
 * VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY (local development, tests): then sign-in is off and
 * every page is open, as before accounts existed. Both values are public by design; row-level
 * security in supabase/migrations/ is what protects the data.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabase: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        // PKCE: the sign-in link / Google redirect returns a one-time code that supabase-js swaps for a
        // session on page load (detectSessionInUrl), instead of tokens in the address bar.
        auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      })
    : null;

export const authEnabled = supabase !== null;
