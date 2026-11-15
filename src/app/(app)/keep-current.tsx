"use client";

import { useEffect } from "react";
import { consoleMayReload, REQUIRED_UPDATE, watchForUpdate, type Version } from "@/lib/release";
import { leaveWarningActive } from "@/lib/use-leave-warning";
import { isListening } from "./(consoles)/scriptures/use-live-service";

// After a deploy, a tab that's already open keeps running the code it loaded
// (moving between consoles and settings never downloads new code). This
// picks the new version up silently, at a moment nobody would notice: never
// during a service, never mid-upload, only when the tab is out of sight or
// left alone (lib/release). Nothing is ever shown about it: churches should
// only ever see a console that works.

export function KeepCurrent() {
  useEffect(() => {
    let newer: Version | null = null;
    let lastInput = Date.now();
    let hiddenSince = document.visibilityState === "hidden" ? Date.now() : 0;
    const touched = () => (lastInput = Date.now());
    const onVisibility = () => (hiddenSince = document.visibilityState === "hidden" ? Date.now() : 0);
    const events = ["pointerdown", "keydown", "wheel"] as const;
    for (const e of events) window.addEventListener(e, touched, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    const stop = watchForUpdate((v) => (newer = v));
    const timer = setInterval(() => {
      if (!newer) return;
      const now = Date.now();
      const safe = consoleMayReload({
        required: newer.required > REQUIRED_UPDATE,
        listening: isListening(),
        leaveWarning: leaveWarningActive(),
        hiddenMs: hiddenSince ? now - hiddenSince : 0,
        idleMs: now - lastInput,
      });
      if (safe) location.reload();
    }, 30_000);
    return () => {
      stop();
      clearInterval(timer);
      for (const e of events) window.removeEventListener(e, touched);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);
  return null;
}
