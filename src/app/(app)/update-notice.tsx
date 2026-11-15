"use client";

import { RefreshCw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { consoleMayReload, REQUIRED_UPDATE, watchForUpdate, type Version } from "@/lib/release";
import { leaveWarningActive } from "@/lib/use-leave-warning";
import { isListening } from "./(consoles)/scriptures/use-live-service";

// After a deploy, a tab that's already open keeps running the code it loaded
// (moving between consoles and settings never downloads new code). This
// watches for a new version (lib/release: a static file, every few
// minutes and when the tab comes back into view) and offers a reload. It
// waits while a service is live so nothing is cut off mid-sermon.
//
// A deploy marked required (REQUIRED_UPDATE) reloads by itself at the next
// safe moment: no service listening, nothing that asks before leaving, and
// the tab out of sight or untouched for a while.

/** Untouched this long, a console may reload itself for a required update. */
const QUIET_MS = 10 * 60_000;

export function UpdateNotice() {
  const [newer, setNewer] = useState<Version | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [, setTick] = useState(0);
  const lastInput = useRef(0);

  useEffect(() => watchForUpdate(setNewer), []);

  // A required update: reload at the next safe moment.
  useEffect(() => {
    if (!newer || newer.required <= REQUIRED_UPDATE) return;
    lastInput.current = Date.now();
    const touched = () => (lastInput.current = Date.now());
    const events = ["pointerdown", "keydown", "wheel"] as const;
    for (const e of events) window.addEventListener(e, touched, { passive: true });
    const timer = setInterval(() => {
      const safe = consoleMayReload({
        required: newer.required,
        loaded: REQUIRED_UPDATE,
        listening: isListening(),
        leaveWarning: leaveWarningActive(),
        hidden: document.visibilityState === "hidden",
        idleMs: Date.now() - lastInput.current,
        quietMs: QUIET_MS,
      });
      if (safe) location.reload();
    }, 30_000);
    return () => {
      clearInterval(timer);
      for (const e of events) window.removeEventListener(e, touched);
    };
  }, [newer]);

  // While a service is live the notice waits; look again every half minute.
  const waiting = !!newer && isListening();
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => setTick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, [waiting]);

  if (!newer || newer.build === dismissed || waiting) return null;
  return (
    <div role="status" className="fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
      <div className="flex items-center gap-3 rounded-full bg-ink py-2 pr-2 pl-5 text-sm text-bg shadow-pop">
        <span>ReedArk has been updated. Reload to get the latest.</span>
        <button
          type="button"
          onClick={() => location.reload()}
          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-accent-fill px-3.5 font-bold text-on-accent transition hover:brightness-105"
        >
          <RefreshCw size={14} /> Reload
        </button>
        <button type="button" onClick={() => setDismissed(newer.build)} aria-label="Not now" className="grid h-8 w-8 place-items-center rounded-full text-bg/70 hover:text-bg">
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
