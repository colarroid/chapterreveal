"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { COOKIE_DOMAIN } from "@/lib/app-host";

let client: SupabaseClient | null = null;

/** One browser client per tab, so the realtime socket is shared. */
export function supabaseBrowser(): SupabaseClient {
  if (!client) {
    // On the parent domain once it's shared, so the console's own address and the website share a sign-in.
    client = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, COOKIE_DOMAIN ? { cookieOptions: { domain: COOKIE_DOMAIN } } : undefined);
  }
  return client;
}
