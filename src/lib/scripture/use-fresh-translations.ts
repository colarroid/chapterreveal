"use client";

import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { storedBibleUrl, type TranslationInfo } from "./translations";

/** How often an open console checks for a Bible uploaded again on the admin site. */
const EVERY_MS = 10 * 60_000;

/**
 * The translation list the page loaded with, kept up to date with new
 * versions uploaded on the admin site (a corrected NLT, say). Each version
 * has its own address (storedBibleUrl), so a new one downloads fresh and
 * the copy kept offline for the old one is simply no longer used. Checked
 * when the console is looked at again (a laptop opened on Sunday morning
 * with the tab still open), when the internet comes back, and every few
 * minutes while it's open.
 */
export function useFreshTranslations(initial: TranslationInfo[]): TranslationInfo[] {
  const [list, setList] = useState(initial);
  useEffect(() => {
    let busy = false;
    const check = async () => {
      if (busy || document.visibilityState !== "visible" || !navigator.onLine) return;
      busy = true;
      try {
        const { data } = await supabaseBrowser().from("translations").select("id, version").eq("published", true);
        if (!data) return;
        const now = new Map((data as { id: string; version: number }[]).map((r) => [r.id, r.version]));
        setList((cur) => {
          let changed = false;
          const next = cur.map((t) => {
            const v = now.get(t.id);
            // Built-in ones (served by the app) and ones no longer published stay as they are.
            if (!t.encrypted || v === undefined) return t;
            const url = storedBibleUrl(t.id, v);
            if (url === t.url) return t;
            changed = true;
            return { ...t, url };
          });
          return changed ? next : cur;
        });
      } finally {
        busy = false;
      }
    };
    const onChange = () => void check();
    document.addEventListener("visibilitychange", onChange);
    window.addEventListener("focus", onChange);
    window.addEventListener("online", onChange);
    const t = setInterval(onChange, EVERY_MS);
    return () => {
      document.removeEventListener("visibilitychange", onChange);
      window.removeEventListener("focus", onChange);
      window.removeEventListener("online", onChange);
      clearInterval(t);
    };
  }, []);
  return list;
}
