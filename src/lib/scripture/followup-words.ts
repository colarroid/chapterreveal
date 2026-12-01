// "Verse N" on its own goes to the chapter last named. But preachers move
// between passages without naming the new one each time, and name others in
// passing (a recap, "same thing in Galatians 6:15"), so the chapter last
// named isn't always the one in hand. In the new sermons of 2026-12-01 about
// one "verse N" in fifty went to the wrong place that way:
//
//   Ephesians 2 read from verse 11, then Galatians 6:15 quoted: "Verse 14,
//   for he is our peace" went up as Galatians 6:14 (Ephesians 2:14);
//   Philippians 3 read, then Matthew 22:29 quoted: "verse eight, yea,
//   doubtless, I count all things but loss" was Matthew 22:8 (Philippians 3:8).
//
// When the words said after "verse N" are clearly the verse N of another
// chapter named lately (ParseContext.recent), and clearly not the chapter
// last named's, that chapter is meant. Nothing else changes: a "verse N"
// with no words after it, or words matching neither, or both, stays where
// it was.

import type { Detection, ParseContext } from "./parser";
import { contentWords } from "./word-overlap";

/** Fewer words said after it than this: nothing to tell by. */
const MIN_WORDS = 3;
/** Of the words said, this share in the other chapter's verse… */
const MATCH = 0.5;
/** …and this much more than in the chapter last named's. */
const MARGIN = 0.3;

/** Of the words said (that could pick out a verse), the share in `verse`. */
function share(said: string[], verse: string | undefined): number {
  if (!verse || !said.length) return 0;
  const has = new Set(contentWords(verse));
  return said.filter((w) => has.has(w)).length / said.length;
}

/**
 * A "verse N" follow-up in `line`, moved to the recent chapter whose verse N
 * its words are (see above). `recent`: the chapters named lately, before this
 * line; `verseText`: a verse's words in the translation in use.
 */
export function followupByWords(d: Detection, line: string, recent: ParseContext["recent"], verseText: (book: number, chapter: number, verse: number) => string | undefined): Detection {
  if (d.kind !== "followup" || d.ref.verseStart === undefined || !recent?.length || d.end === undefined) return d;
  const said = [...new Set(contentWords(line.slice(d.end)))];
  if (said.length < MIN_WORDS) return d;
  const v = d.ref.verseStart;
  const here = share(said, verseText(d.ref.book, d.ref.chapter, v));
  let best: { book: number; chapter: number; s: number } | null = null;
  for (const [book, chapter] of recent) {
    if (book === d.ref.book && chapter === d.ref.chapter) continue;
    const s = share(said, verseText(book, chapter, v));
    if (s >= MATCH && s - here >= MARGIN && (!best || s > best.s)) best = { book, chapter, s };
  }
  if (!best) return d;
  const ref = { ...d.ref, book: best.book, chapter: best.chapter };
  // A range past that chapter's end: its first verse.
  if (ref.verseEnd !== undefined && !verseText(best.book, best.chapter, ref.verseEnd)) delete ref.verseEnd;
  return { ...d, ref };
}

/** After a line: if its last reference was moved by its words, the next "verse N" means that chapter too. */
export function contextAfterWords(ctx: ParseContext, moved: Detection | undefined): ParseContext {
  if (!moved) return ctx;
  const { book, chapter } = moved.ref;
  return { ...ctx, book, chapter, recent: [[book, chapter], ...(ctx.recent ?? []).filter(([b, c]) => b !== book || c !== chapter)] };
}
