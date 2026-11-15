"use client";

// A copy, on this computer, of the song list and the slides the consoles
// last opened with, so a console never has to show an error when the
// server can't give them: it opens with the copy while it fetches a fresh
// one (workspace.tsx). Kept per church in the browser's cache store, like
// the songs' words (lib/songs/store.ts), and cleared with them on sign out.

const STORE = "reedark-console-lists";
const key = (kind: "songs" | "slides", churchId: string) => `/kept/${kind}/${churchId}`;

export async function keptList<T>(kind: "songs" | "slides", churchId: string): Promise<T | null> {
  try {
    const hit = await (await caches.open(STORE)).match(key(kind, churchId));
    return hit ? ((await hit.json()) as T) : null;
  } catch {
    return null;
  }
}

export function keepList(kind: "songs" | "slides", churchId: string, list: unknown) {
  void (async () => {
    try {
      await (await caches.open(STORE)).put(key(kind, churchId), new Response(JSON.stringify(list), { headers: { "Content-Type": "application/json" } }));
    } catch {
      // Storage blocked or full: the console just won't have a copy next time.
    }
  })();
}

/** On sign out, with the other copies. */
export function forgetLists() {
  void globalThis.caches?.delete(STORE).catch(() => {});
}
