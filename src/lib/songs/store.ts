"use client";

// Every song's words for the worship console: the whole ReedArk library,
// since detection listens for any song, with the church's own version where
// it has one and each song marked in its library or not. Loading them all takes a few seconds, so they're kept:
//   - in memory, so switching tabs and coming back is instant;
//   - in the browser (Cache Storage), so the next visit opens straight away
//     while a fresh copy downloads in the background.
// They come from the server (api/songs/library) encrypted with the church's
// key, and the copy kept in the browser is encrypted the same way: only this
// console can read it (lib/scripture/bible-crypto). Signing out clears them.
import { doing } from "@/lib/live/stalls";
import { decryptBible, sealHere } from "@/lib/scripture/bible-crypto";

export type { FullSong, TagRow } from "./full-song";
export { fromTag, TAG_COLUMNS } from "./full-song";
import type { FullSong } from "./full-song";

/** The encrypted copies. ("scripture-songs" held them in the open: removed.) */
const STORE = "scripture-songs-v2";
const OLD_STORE = "scripture-songs";
/** A copy younger than this isn't downloaded again when the page opens. */
const FRESH_MS = 2 * 60_000;

const storeKey = (churchId: string) => `/__songs/${churchId}.json`;

let memory: { churchId: string; songs: FullSong[]; fetchedAt: number } | null = null;

/** This session's copy, if this church's songs were loaded already. */
export function songsInMemory(churchId: string): FullSong[] | null {
  return memory?.churchId === churchId ? memory.songs : null;
}

/** Whether this session's copy is recent enough to skip downloading again. */
export function songsAreFresh(churchId: string): boolean {
  return memory?.churchId === churchId && Date.now() - memory.fetchedAt < FRESH_MS;
}

/** The copy saved in this browser on an earlier visit. */
export async function storedSongs(churchId: string): Promise<FullSong[] | null> {
  void globalThis.caches?.delete(OLD_STORE).catch(() => {});
  try {
    const hit = await (await caches.open(STORE)).match(storeKey(churchId));
    if (!hit) return null;
    const plain = await decryptBible(await hit.arrayBuffer(), true);
    const done = doing("song library");
    try {
      return JSON.parse(plain) as FullSong[];
    } finally {
      done();
    }
  } catch {
    return null;
  }
}

/** Keeps a copy in memory and in the browser. `fetched`: it just came from the server. */
export function keepSongs(churchId: string, songs: FullSong[], fetched = false) {
  memory = { churchId, songs, fetchedAt: fetched ? Date.now() : memory?.churchId === churchId ? memory.fetchedAt : 0 };
  // Encrypted with the church's key before it's kept.
  void sealHere(JSON.stringify(songs))
    .then(async (sealed) => (await caches.open(STORE)).put(storeKey(churchId), new Response(sealed, { headers: { "Content-Type": "application/octet-stream" } })))
    .catch(() => {});
}

/** Clears the saved songs (on sign out: they include the church's own). */
export function forgetSongs() {
  memory = null;
  void globalThis.caches?.delete(STORE).catch(() => {});
  void globalThis.caches?.delete(OLD_STORE).catch(() => {});
}

/** Every song, from the server, encrypted for this church; opened here. */
export async function fetchAllSongs(churchId: string): Promise<FullSong[]> {
  void churchId;
  const res = await fetch("/api/songs/library", { cache: "no-store" });
  if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Could not load the songs.");
  const plain = await decryptBible(await res.arrayBuffer(), true);
  const done = doing("song library");
  try {
    return JSON.parse(plain) as FullSong[];
  } finally {
    done();
  }
}

/** One library song's words as the library has them (a song just added, or put back), from the server. */
export async function fetchLibrarySong(id: string): Promise<FullSong | null> {
  const res = await fetch(`/api/songs/song/${id}`, { cache: "no-store" });
  if (!res.ok) return null;
  return JSON.parse(await decryptBible(await res.arrayBuffer(), true)) as FullSong;
}
