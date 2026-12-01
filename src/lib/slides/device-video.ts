"use client";

import { useEffect, useSyncExternalStore } from "react";

// Videos on designed slides (a PowerPoint's own, lib/slides/canvas.ts
// VideoLayer) are kept in the church's storage, but played on each computer
// from its own copy: fetched once into this browser (the console's loading
// fetches its church's ahead: lib/offline-kit.ts) and played from there, so
// a service never streams them, a weak connection doesn't stall one, and
// they play with the internet gone. Until a computer has its copy, it plays
// from the internet.

/** Same name as VIDEOS in public/sw.js (kept on update, cleared on sign-out). */
export const VIDEO_CACHE = "scripture-videos-v1";

/** Ready copies, by address: a URL to this browser's copy. */
const ready = new Map<string, string>();
const fetching = new Map<string, Promise<string | null>>();
const watchers = new Set<() => void>();
const subscribe = (fn: () => void) => {
  watchers.add(fn);
  return () => void watchers.delete(fn);
};

/** A video into this browser's copies, unless it's there (ahead of a service: nothing is played). Whether it's there now. */
export async function saveVideo(src: string): Promise<boolean> {
  if (typeof caches === "undefined") return false;
  try {
    const cache = await caches.open(VIDEO_CACHE);
    if (await cache.match(src)) return true;
    const res = await fetch(src, { mode: "cors", credentials: "omit" });
    if (!res.ok) return false;
    await cache.put(src, res);
    return true;
  } catch {
    return false;
  }
}

/** The videos on designed slides in `data` (slides as the console loads them): their addresses. */
export function slideVideoUrls(data: unknown, max = 40): string[] {
  const found = new Set<string>();
  const walk = (v: unknown, depth: number) => {
    if (!v || typeof v !== "object" || depth > 8 || found.size >= max) return;
    if (Array.isArray(v)) return v.forEach((x) => walk(x, depth + 1));
    const o = v as Record<string, unknown>;
    if (o.type === "video" && typeof o.src === "string" && o.src.startsWith("https://res.cloudinary.com/")) found.add(o.src);
    for (const x of Object.values(o)) walk(x, depth + 1);
  };
  walk(data, 0);
  return [...found];
}

/** This browser's copy of a video, fetched first if it hasn't one: a URL to play it from, or null (no internet, no room). */
export function keepVideo(src: string): Promise<string | null> {
  const have = ready.get(src);
  if (have) return Promise.resolve(have);
  let going = fetching.get(src);
  if (!going) {
    going = (async () => {
      if (typeof caches === "undefined") return null;
      try {
        const cache = await caches.open(VIDEO_CACHE);
        let res = await cache.match(src);
        if (!res) {
          const fresh = await fetch(src, { mode: "cors", credentials: "omit" });
          if (!fresh.ok) return null;
          await cache.put(src, fresh.clone()).catch(() => {});
          res = fresh;
        }
        const url = URL.createObjectURL(await res.blob());
        ready.set(src, url);
        for (const w of watchers) w();
        return url;
      } catch {
        return null;
      } finally {
        fetching.delete(src);
      }
    })();
    fetching.set(src, going);
  }
  return going;
}

/** Whether this browser has a copy of the video (without fetching it). */
export async function hasVideo(src: string): Promise<boolean> {
  if (ready.has(src)) return true;
  if (typeof caches === "undefined") return false;
  return !!(await (await caches.open(VIDEO_CACHE).catch(() => null))?.match(src));
}

/** This browser's copy of `src` once it has one (fetching it), else null; none for null. */
export function useDeviceVideo(src: string | null): string | null {
  useEffect(() => {
    if (src) void keepVideo(src);
  }, [src]);
  return useSyncExternalStore(
    subscribe,
    () => (src ? (ready.get(src) ?? null) : null),
    () => null,
  );
}
