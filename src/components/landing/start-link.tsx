"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { onApp } from "@/lib/app-host";

/** Whether this browser holds a sign-in: Supabase keeps it in a cookie, split in numbered parts when it's long. */
const hasSignIn = () => /(?:^|;\s*)sb-[^=;]+-auth-token(?:\.\d+)?=/.test(document.cookie);

// Whether this browser is signed in, checked in the browser rather than on
// the server, so the public pages stay static: served ready-made from the
// cache, fast for visitors and for link previews (WhatsApp) and search
// engines. Starts signed out, then updates once the page has loaded.
//
// Most visitors have never signed in, and the cookie says so. Supabase's code
// (about 50 KB) is only fetched to check a sign-in that is there.
export function useSignedIn() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    let on = true;
    let watch: { unsubscribe: () => void } | null = null;
    let checking = false;
    const check = async () => {
      if (checking || !hasSignIn()) return;
      checking = true;
      try {
        const { supabaseBrowser } = await import("@/lib/supabase/client");
        if (!on) return;
        const auth = supabaseBrowser().auth;
        watch = auth.onAuthStateChange((_e, session) => setSignedIn(!!session)).data.subscription;
        const { data } = await auth.getSession();
        if (on) setSignedIn(!!data.session);
      } catch {
        checking = false; // Offline: looked at again when they come back to the page.
      }
    };
    void check();
    // Signed in from another tab meanwhile.
    const back = () => void check();
    window.addEventListener("focus", back);
    return () => {
      on = false;
      window.removeEventListener("focus", back);
      watch?.unsubscribe();
    };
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
