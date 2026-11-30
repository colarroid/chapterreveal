"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { onApp } from "@/lib/app-host";
import { supabaseBrowser } from "@/lib/supabase/client";

// Whether this browser is signed in, checked in the browser rather than on
// the server, so the public pages stay static: served ready-made from the
// cache, fast for visitors and for link previews (WhatsApp) and search
// engines. Starts signed out, then updates once the page has loaded.
export function useSignedIn() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    const auth = supabaseBrowser().auth;
    auth
      .getSession()
      .then(({ data }) => setSignedIn(!!data.session))
      .catch(() => {});
    const { data } = auth.onAuthStateChange((_e, session) => setSignedIn(!!session));
    return () => data.subscription.unsubscribe();
  }, []);
  return signedIn;
}

/** The page's main button: Set up your church, or Open console once signed in. */
export function StartLink({ className }: { className: string }) {
  const signedIn = useSignedIn();
  return (
    <Link href={onApp(signedIn ? "/scriptures" : "/signup")} className={className}>
      {signedIn ? "Open console" : "Set up your church"}
    </Link>
  );
}
