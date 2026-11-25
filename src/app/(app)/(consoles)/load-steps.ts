"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { ConsolePath } from "./active";

// What each console has loaded so far (named so Next.js does not take it for a route's loading.tsx), for the loader shown while a console
// opens (console-loader.tsx). Each console marks its steps as they finish;
// the loader reads them. Kept for the page's life: a console opened again
// is already loaded.

export const STEPS: Record<ConsolePath, { key: string; label: string }[]> = {
  "/scriptures": [
    { key: "data", label: "Signing you in" },
    { key: "bible", label: "Loading the Bible" },
  ],
  "/songs": [
    { key: "list", label: "Loading your song list" },
    { key: "words", label: "Loading the song library" },
  ],
  "/slides": [{ key: "slides", label: "Loading your slides and announcements" }],
};

/** Every console's steps, the order the loading screen lists them in. */
export const ALL_STEPS: { path: ConsolePath; key: string; label: string }[] = (["/scriptures", "/songs", "/slides"] as const).flatMap((path) => STEPS[path].map((s) => ({ path, ...s })));

/** Whether every step of every console is done. */
export function useAllStepsDone(): boolean {
  const a = useStepsDone("/scriptures");
  const b = useStepsDone("/songs");
  const c = useStepsDone("/slides");
  const done: Record<ConsolePath, ReadonlySet<string>> = { "/scriptures": a, "/songs": b, "/slides": c };
  return ALL_STEPS.every((s) => done[s.path].has(s.key));
}

const done = new Map<ConsolePath, ReadonlySet<string>>();
const listeners = new Set<() => void>();
const EMPTY: ReadonlySet<string> = new Set();

export function markLoaded(path: ConsolePath, step: string) {
  const had = done.get(path) ?? EMPTY;
  if (had.has(step)) return;
  done.set(path, new Set([...had, step]));
  for (const l of listeners) l();
}

/** Marks `step` of `path` loaded once `when` is true. */
export function useLoaded(path: ConsolePath, step: string, when: boolean) {
  useEffect(() => {
    if (when) markLoaded(path, step);
  }, [path, step, when]);
}

export function useStepsDone(path: ConsolePath): ReadonlySet<string> {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => done.get(path) ?? EMPTY,
    () => EMPTY,
  );
}
