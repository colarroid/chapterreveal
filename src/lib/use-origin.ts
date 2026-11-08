"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};

/**
 * This site's address ("https://reedark.com"), for links the operator
 * copies or opens. Empty while rendering on the server, which doesn't know
 * it; the browser fills it in as the page comes alive, without a mismatch.
 */
export function useOrigin(): string {
  return useSyncExternalStore(
    never,
    () => location.origin,
    () => "",
  );
}

/**
 * The main site's address, even from the console's own (app.reedark.com):
 * for the output screen addresses copied into OBS and vMix, which mustn't
 * change. Empty on the server.
 */
export function useSiteOrigin(): string {
  return useSyncExternalStore(
    never,
    () => location.origin.replace(/\/\/app\./i, "//"),
    () => "",
  );
}

/** Whether a media query matches now, kept up to date; `server` while rendering on the server. */
export function useMediaQuery<T extends boolean | null>(query: string, server: T): boolean | T {
  return useSyncExternalStore<boolean | T>(
    (changed) => {
      const mq = matchMedia(query);
      mq.addEventListener("change", changed);
      return () => mq.removeEventListener("change", changed);
    },
    () => matchMedia(query).matches,
    () => server,
  );
}
