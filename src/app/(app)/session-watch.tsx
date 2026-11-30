"use client";

import { LogIn } from "lucide-react";
import { useEffect, useState } from "react";
import { isSigningOut, supabaseBrowser } from "@/lib/supabase/client";

// When this tab's sign-in is gone (Supabase no longer has it: signed out
// elsewhere, expired, or a copy gone stale), the console asks for it
// plainly, like any app would, instead of carrying on half-working while its
// requests quietly fail. The wording stays calm on purpose: nothing about
// errors or what went wrong. Nothing on the page changes: a service that's
// live keeps listening and the screen keeps what's up. Signing in happens in
// a new tab, and this one notices and picks the new sign-in up.

const CHECK_EVERY_MS = 5000;

export function SessionWatch() {
  const [lost, setLost] = useState(false);

  useEffect(() => {
    const { data } = supabaseBrowser().auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" && !isSigningOut()) setLost(true);
      else if (session) setLost(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Signed in again in another tab: the shared cookie has it.
  useEffect(() => {
    if (!lost) return;
    const timer = setInterval(async () => {
      const { data } = await supabaseBrowser().auth.getSession();
      if (data.session) setLost(false);
    }, CHECK_EVERY_MS);
    return () => clearInterval(timer);
  }, [lost]);

  if (!lost) return null;
  const next = typeof window === "undefined" ? "/" : `${window.location.pathname}${window.location.search}`;
  return (
    <div role="status" className="fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
      <div className="flex items-center gap-2.5 rounded-full bg-menu py-2 pr-2 pl-3 text-sm text-ink shadow-pop ring-1 ring-line-strong">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink/10">
          <LogIn size={15} />
        </span>
        <span>Signed out. Sign in to continue.</span>
        <a
          href={`/login?next=${encodeURIComponent(next)}`}
          target="_blank"
          rel="noopener"
          className="rounded-full bg-accent-fill px-4 py-1.5 font-bold whitespace-nowrap text-on-accent"
        >
          Sign in
        </a>
      </div>
    </div>
  );
}
