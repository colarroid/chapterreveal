// "Verse sixteen" goes to the chapter last named. But when two chapters of a
// book were just named in passing, with no verse ("In Exodus, I think
// chapter twenty seven and then chapter thirty also…"), which one it means
// can't be told, and it may not be either: at Hope Nation (2026-11-22) it
// was the passage being read, Romans 15:16, and Exodus 30:16 went up. Such
// a verse is a card ("Likely"), checked by the AI and picked by the operator,
// not put up by itself.

import type { Detection } from "./parser";

/** Chapters of one book named on their own (no verse) lately. */
export interface ChaptersNamed {
  book: number;
  chapters: number[];
  at: number;
}

/** How long chapters named in passing keep a following "verse N" in doubt. */
export const UNSURE_MS = 60_000;
/** Likely: a card, not shown by itself. */
const LIKELY = 0.75;

/** After a finished line: the chapters named on their own so far, or none once a verse is named. */
export function chaptersNamed(before: ChaptersNamed | null, dets: Detection[], now: number): ChaptersNamed | null {
  let out = before && now - before.at < UNSURE_MS ? before : null;
  for (const d of dets) {
    // ("chapter thirty also", with no book, is a follow-up to the book named before.)
    if (d.kind !== "explicit" && d.kind !== "followup") continue;
    // A verse named: what follows is about it.
    if (d.ref.verseStart !== undefined) return null;
    if (out && out.book === d.ref.book) out = { book: out.book, chapters: [...new Set([...out.chapters, d.ref.chapter])], at: now };
    else out = { book: d.ref.book, chapters: [d.ref.chapter], at: now };
  }
  return out;
}

/** A "verse N" after more than one chapter of its book was just named on its own: Likely, not Clear. */
export function unsureFollowup(d: Detection, named: ChaptersNamed | null, now: number): Detection {
  if (d.kind !== "followup" || !named || named.chapters.length < 2 || now - named.at >= UNSURE_MS) return d;
  if (d.ref.book !== named.book || !named.chapters.includes(d.ref.chapter) || d.confidence <= LIKELY) return d;
  return { ...d, confidence: LIKELY };
}
