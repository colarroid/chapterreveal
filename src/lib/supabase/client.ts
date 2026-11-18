"use client";

import { createBrowserClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { COOKIE_DOMAIN } from "@/lib/app-host";
import { guardRefreshes } from "./refresh-guard";

/**
 * The live link's heartbeat from a worker: browsers slow a window's own
 * timers when it isn't in front (a console behind another window, vMix or
 * OBS drawing a browser source off screen), the heartbeat runs late, and
 * Supabase drops the link. Until it's back, slides go the slow way. A
 * worker's timer keeps time.
 */
const REALTIME = { worker: true };

let client: SupabaseClient | null = null;

/** One browser client per tab, so the realtime socket is shared. */
export function supabaseBrowser(): SupabaseClient {
  if (!client) {
    client = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      // On the parent domain once it's shared, so the console's own address and the website share a sign-in.
      ...(COOKIE_DOMAIN ? { cookieOptions: { domain: COOKIE_DOMAIN } } : {}),
      // Sign-in refreshes go through a guard, so no tab can flood Supabase (lib/supabase/refresh-guard.ts).
      global: { fetch: guardRefreshes({ fetch: (...a) => fetch(...a) }) },
      realtime: REALTIME,
    });
  }
  return client;
}

let signingOut = false;

/** The person chose to sign out: losing the sign-in is expected, not news (see session-watch). */
export function markSigningOut() {
  signingOut = true;
}

/** Whether this tab is signing out on purpose. */
export const isSigningOut = () => signingOut;

let screenClient: SupabaseClient | null = null;

/**
 * For the output page (/screen/…), which is never signed in: the anon key
 * only, no session read from the operator's cookies, nothing refreshed,
 * nothing stored.
 *
 * It used to share the console's client. Opened in the operator's own
 * browser (the projector in a second window), it picked up their session
 * from the cookies and refreshed it itself, outside the proxy (which skips
 * /screen, so never fixes a stale or doubled cookie there) and racing the
 * console tab for the same rotating refresh token. Once its copy of the
 * token was gone, every realtime reconnect and poll tried again: on
 * 15 November, over 4,000 refreshes in 18 minutes from one church, until
 * Supabase rate-limited its address and nobody there could sign in.
 */
export function supabaseScreen(): SupabaseClient {
  if (!screenClient) {
    screenClient = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "reedark-screen" },
      realtime: REALTIME,
    });
  }
  return screenClient;
}
