"use client";

import { useEffect, useSyncExternalStore } from "react";

// Videos on designed slides (a PowerPoint's own, lib/slides/canvas.ts
// VideoLayer) are never uploaded: they're usually big. The computer that
// imports the presentation keeps a copy in this browser's storage, and its
// screens (projector windows in the same browser) play it from there, with
// or without the internet. Another computer has no copy until the
// presentation is imported there too, or the video file is chosen for it in
// the editor; its screens show the video's first frame meanwhile.
//
// A video is kept by a fingerprint of its file (its size and its first and
// last megabyte), so the same video imported twice is kept once, and a file
// chosen later can be told apart from the wrong one.

/** Same name as VIDEOS in public/sw.js (which keeps it on update). */
export const VIDEO_CACHE = "scripture-videos-v1";

/** Where a kept video sits in the store (an address only the store uses: nothing fetches it). */
const keyUrl = (key: string) => `${typeof location === "undefined" ? "http://localhost" : location.origin}/__device-video/${key}`;

const EDGE = 1024 * 1024;

/** A video file's fingerprint: 64 hex characters. */
export async function fingerprint(file: Blob): Promise<string> {
  const head = await file.slice(0, EDGE).arrayBuffer();
  const tail = await file.slice(Math.max(EDGE, file.size - EDGE)).arrayBuffer();
  const size = new TextEncoder().encode(String(file.size));
  const all = new Uint8Array(size.length + head.byteLength + tail.byteLength);
  all.set(size, 0);
  all.set(new Uint8Array(head), size.length);
  all.set(new Uint8Array(tail), size.length + head.byteLength);
  const digest = await crypto.subtle.digest("SHA-256", all);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Ready copies in this window, by fingerprint: an address to play each from. */
const ready = new Map<string, string>();
const looking = new Map<string, Promise<string | null>>();
/** Looked for and not kept here. */
const missing = new Set<string>();
const watchers = new Set<() => void>();
const changed = () => watchers.forEach((w) => w());
const subscribe = (fn: () => void) => {
  watchers.add(fn);
  return () => void watchers.delete(fn);
};

/**
 * Keeps a video on this computer (asking the browser not to clear it when
 * space runs low): its fingerprint, or null when it can't be kept (no room,
 * or storage blocked).
 */
export async function storeVideo(file: Blob): Promise<string | null> {
  if (typeof caches === "undefined") return null;
  try {
    const key = await fingerprint(file);
    const cache = await caches.open(VIDEO_CACHE);
    if (!(await cache.match(keyUrl(key)))) await cache.put(keyUrl(key), new Response(file, { headers: { "Content-Type": file.type || "video/mp4" } }));
    void navigator.storage?.persist?.().catch(() => false);
    // Anything already waiting for it here plays it now.
    looking.delete(key);
    missing.delete(key);
    void findVideo(key);
    return key;
  } catch {
    return null;
  }
}

/** This computer's copy of a video: an address to play it from, or null (not kept here). */
export function findVideo(key: string): Promise<string | null> {
  const have = ready.get(key);
  if (have) return Promise.resolve(have);
  let going = looking.get(key);
  if (!going) {
    going = (async () => {
      if (typeof caches === "undefined") return null;
      try {
        const res = await (await caches.open(VIDEO_CACHE)).match(keyUrl(key));
        if (!res) {
          missing.add(key);
          looking.delete(key);
          changed();
          return null;
        }
        const url = URL.createObjectURL(await res.blob());
        ready.set(key, url);
        changed();
        return url;
      } catch {
        return null;
      }
    })();
    looking.set(key, going);
  }
  return going;
}

/** This computer's copy of the video with this fingerprint, once found; null while looking, or if it isn't here. */
export function useDeviceVideo(key: string | null): string | null {
  useEffect(() => {
    if (key) void findVideo(key);
  }, [key]);
  return useSyncExternalStore(
    subscribe,
    () => (key ? (ready.get(key) ?? null) : null),
    () => null,
  );
}

/** Whether this computer has the video (looking, if need be): null while it looks. */
export function useHasVideo(key: string | null): boolean | null {
  const url = useDeviceVideo(key);
  const gone = useSyncExternalStore(
    subscribe,
    () => (key ? missing.has(key) : false),
    () => false,
  );
  return url ? true : gone ? false : null;
}
