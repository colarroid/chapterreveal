// The verse-wording indexes (lib/scripture/verse-text.ts), kept in the
// browser between visits. Building one takes about half a second on a fast
// computer, several on a church laptop, and a console listens for up to five
// translations: until they're built, verses read or quoted aren't
// recognised. Read back, one takes a few milliseconds.
//
// Kept per release of ReedArk: a new release builds them again once, so an
// index is never read by code that builds them differently. Not kept in
// development, where the code changes without a new release.

import { doing } from "@/lib/live/stalls";
import { LOADED_BUILD } from "@/lib/release";
import { buildAway } from "@/lib/workers/build-away";
import type { Translation } from "./bible";
import { VerseTextIndex } from "./verse-text";

const STORE = "reedark-verse-index";

/** What's in a translation, roughly: the same id with other text (a new version) gets a new index. */
function fingerprint(t: Translation): string {
  let verses = 0;
  let chars = 0;
  for (const chapters of t.books) for (const vs of chapters ?? []) for (const v of vs ?? []) if (v) {
    verses++;
    chars += v.length;
  }
  return `${verses}-${chars}`;
}

const keyFor = (t: Translation) => `/__verse-index/${LOADED_BUILD}/${encodeURIComponent(t.id)}-${fingerprint(t)}`;

/** The translation's index: kept from an earlier visit, or built now (and kept). */
export async function verseIndexFor(t: Translation): Promise<VerseTextIndex> {
  const keep = LOADED_BUILD !== "dev" && typeof caches !== "undefined";
  const key = keep ? keyFor(t) : "";
  if (keep) {
    try {
      const hit = await (await caches.open(STORE)).match(key);
      const index = hit ? VerseTextIndex.fromBytes(await hit.arrayBuffer()) : null;
      if (index) return index;
    } catch {}
  }
  // On another thread; or, with none to be had, here in small pieces.
  let bytes = await buildAway({ kind: "verses", books: t.books });
  let index = bytes && VerseTextIndex.fromBytes(bytes);
  if (!index) {
    bytes = null;
    const done = doing("verse index");
    index = await VerseTextIndex.build(t).finally(done);
  }
  const kept = bytes ?? (keep ? index.toBytes() : null);
  if (kept && keep) {
    void caches
      .open(STORE)
      .then(async (c) => {
        await c.put(key, new Response(kept, { headers: { "Content-Type": "application/octet-stream" } }));
        // Those from earlier releases aren't read again.
        for (const req of await c.keys()) if (!new URL(req.url).pathname.startsWith(`/__verse-index/${LOADED_BUILD}/`)) void c.delete(req);
      })
      .catch(() => {});
  }
  return index;
}
