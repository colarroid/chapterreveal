"use client";

import { createBrowserClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

/** One browser client per tab, so the realtime socket is shared. */
export function supabaseBrowser(): SupabaseClient {
  if (!client) {
    client = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
  }
  return client;
}

let screenClient: SupabaseClient | null = null;

/**
 * For the output page (/screen/…), which is never signed in: the anon key
 * only, no session read from the operator's cookies, nothing refreshed,
 * nothing stored.
 *
 * It used to share the console's client. Opened in the operator's own
 * browser (the projector as a second window), it then picked up their
 * session from the cookies and refreshed it on its own, outside the
 * middleware and racing the console tab for the same rotating refresh
 * token. Once that token was used up, every realtime reconnect and poll
 * tried again: thousands of refreshes in minutes from one church, until
 * Supabase rate-limited its address and nobody there could sign in.
 */
export function supabaseScreen(): SupabaseClient {
  if (!screenClient) {
    screenClient = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "reedark-screen" },
    });
  }
  return screenClient;
}
