// Opening a verse in the Scriptures console from another console (Song Lyrics,
// for a verse said in prayer). The Scriptures console may not be mounted yet
// (workspace.tsx mounts a console the first time it's opened), so the verse
// waits here until it takes it.

import type { VerseRef } from "@/lib/scripture/parser";

export const OPEN_VERSE_EVENT = "reedark:open-verse";
let pending: { ref: VerseRef; live: boolean } | null = null;

/** Switch to Scriptures with this verse; `live`: and put it on the screen (the sermon has started). */
export function openVerse(ref: VerseRef, live = false) {
  pending = { ref, live };
  window.dispatchEvent(new Event(OPEN_VERSE_EVENT));
  if (window.location.pathname !== "/scriptures") window.history.pushState(null, "", "/scriptures");
}

/** The verse waiting to be opened, once: for the Scriptures console. */
export function takeOpenVerse(): { ref: VerseRef; live: boolean } | null {
  const r = pending;
  pending = null;
  return r;
}
