/**
 * Google's own sign-in button (Google Identity Services). Google hands the signed-in user's ID token
 * straight to this page, which passes it to Supabase (`signInWithIdToken`), so Google's screen names
 * this site instead of the Supabase project's address that the redirect flow goes through.
 *
 * Only on the origins listed in VITE_GOOGLE_ORIGINS (they must also be the OAuth client's
 * "Authorized JavaScript origins", which takes exact addresses only): Vercel previews and anything
 * else keep the redirect flow (`signInWithOAuth`). Google's script is loaded only when a sign-in
 * button is shown.
 */

interface IdConfig {
  client_id: string;
  callback: (response: { credential?: string }) => void;
  nonce?: string;
  ux_mode?: "popup";
  use_fedcm_for_button?: boolean;
  auto_select?: boolean;
  cancel_on_tap_outside?: boolean;
}
interface ButtonOptions {
  type?: "standard";
  theme?: "outline" | "filled_blue" | "filled_black";
  size?: "large" | "medium" | "small";
  text?: "signin_with" | "signup_with" | "continue_with" | "signin";
  shape?: "rectangular" | "pill" | "circle" | "square";
  logo_alignment?: "left" | "center";
  width?: number;
}
export interface GoogleId {
  initialize: (config: IdConfig) => void;
  renderButton: (parent: HTMLElement, options: ButtonOptions) => void;
}
declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleId } };
  }
}

const SCRIPT = "https://accounts.google.com/gsi/client";

/** The OAuth client ID if Google's button can be used on this origin, else null (use the redirect). */
export function googleClientId(origin = window.location.origin): string | null {
  const env = import.meta.env as Record<string, string | undefined>;
  const id = env.VITE_GOOGLE_CLIENT_ID?.trim();
  const origins = (env.VITE_GOOGLE_ORIGINS ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  return id && origins.includes(origin) ? id : null;
}

let loading: Promise<GoogleId> | null = null;

/** Google's script, loaded once; rejects if it can't load (blocked, offline), so the caller falls back. */
export function loadGoogleId(): Promise<GoogleId> {
  const ready = window.google?.accounts?.id;
  if (ready) return Promise.resolve(ready);
  loading ??= new Promise<GoogleId>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => {
      const id = window.google?.accounts?.id;
      if (id) resolve(id);
      else reject(new Error("Google sign-in didn't load"));
    };
    s.onerror = () => {
      reject(new Error("Google sign-in didn't load"));
    };
    document.head.appendChild(s);
  }).catch((e: unknown) => {
    loading = null; // let a later visit to the page try again
    throw e;
  });
  return loading;
}

/**
 * A fresh nonce pair: Google puts `hashed` (SHA-256, hex) in the ID token, and Supabase checks the
 * token against `raw`, so a token caught elsewhere can't be replayed here.
 */
export async function makeNonce(): Promise<{ raw: string; hashed: string }> {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const raw = btoa(String.fromCharCode(...bytes));
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  const hashed = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  return { raw, hashed };
}
