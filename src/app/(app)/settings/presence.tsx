"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { CONSOLE_CHANNEL, type ConsoleMessage } from "@/lib/live/screen";

const SAY_AT_MOST_EVERY_MS = 15_000;

// Settings opens in its own tab from a console, so this tab says when someone
// is using it: a service that's quiet meanwhile doesn't end on silence. Only
// someone actually using it counts, or a tab forgotten here would keep a
// finished service open for ever. Saved in another tab: this one catches up.
export function SettingsPresence() {
  const router = useRouter();
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const bc = new BroadcastChannel(CONSOLE_CHANNEL);
    bc.onmessage = (e: MessageEvent<ConsoleMessage>) => {
      if (e.data?.type === "display" || e.data?.type === "settings") router.refresh();
    };
    let said = 0;
    const say = () => {
      if (document.visibilityState !== "visible" || Date.now() - said < SAY_AT_MOST_EVERY_MS) return;
      said = Date.now();
      bc.postMessage({ type: "activity" } satisfies ConsoleMessage);
    };
    say();
    const events = ["pointerdown", "keydown", "scroll", "input"] as const;
    for (const ev of events) window.addEventListener(ev, say, { passive: true, capture: true });
    document.addEventListener("visibilitychange", say);
    return () => {
      for (const ev of events) window.removeEventListener(ev, say, { capture: true });
      document.removeEventListener("visibilitychange", say);
      bc.close();
    };
  }, [router]);
  return null;
}
