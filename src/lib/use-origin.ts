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
