"use client";

import { LogIn } from "lucide-react";
import { useEffect, useState } from "react";
import { isSigningOut, supabaseBrowser } from "@/lib/supabase/client";

// When this tab's sign-in is gone (Supabase no longer has it: signed out
// elsewhere, expired, or a copy gone stale), the console says so, instead
// of carrying on half-working while its requests quietly fail. Nothing on
// the page changes: a service that's live keeps listening and the screen
// keeps what's up. Signing in again happens in a new tab, and this one
// notices and picks the new sign-in up. Same pill as the offline notice.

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
    <div role="alert" className="fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
      <div className="flex items-center gap-2.5 rounded-full bg-ink py-2 pr-2 pl-3 text-sm text-bg shadow-pop">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-bg/15">
          <LogIn size={15} />
        </span>
        <span>You&apos;ve been signed out on this computer. What&apos;s on screen stays up.</span>
        <a
          href={`/login?next=${encodeURIComponent(next)}`}
          target="_blank"
          rel="noopener"
          className="rounded-full bg-accent-fill px-4 py-1.5 font-bold whitespace-nowrap text-on-accent"
        >
          Sign in again
        </a>
      </div>
    </div>
  );
}
