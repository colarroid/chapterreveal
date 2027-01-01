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

/**
 * A chapter the next "verse N" may not mean, because nobody clearly named it.
 * - "words": it came from a verse known by its words. Six times in seven the
 *   next "verse N" was in that chapter (every service to 2026-12-27); the
 *   seventh was "Let's open our Bibles to verse four", a new passage whose
 *   book went unheard (Deuteronomy 8), and Proverbs 16:4 went up at The Hope
 *   Nation Church until the operator put it right.
 * - "unsure": it came from a card, not heard clearly: "chapter five seven" was
 *   John 5:7, the AI said no, and "Verse forty" still put up John 5:40 (The
 *   Habitat Church, 2026-12-27).
 */
export interface ShakyChapter {
  book: number;
  chapter: number;
  from: "words" | "unsure";
}

/** Clear enough to go up by itself. */
const CLEAR = 0.8;
/** A chapter named with its book and no verse yet scores 0.55 (parser.ts); a book that's also a name or a word, less. */
const CHAPTER_NAMED = 0.55;
/** Turning to a passage, not going on in the one that's up. */
const TURNS_TO = /\b(?:open|turn)\s+(?:with\s+me\s+)?(?:(?:to|in|your|our|the|up)\s+)*(?:bibles?|scriptures?|verse)\b/i;

/** After a finished line: whether the chapter in hand (it was `was`) is one nobody clearly named. */
export function shakyAfter(before: ShakyChapter | null, was: { book?: number; chapter?: number }, dets: Detection[]): ShakyChapter | null {
  let out = before;
  let now = was;
  for (const d of dets) {
    if (d.kind !== "explicit" && d.kind !== "followup") continue;
    const same = now.book === d.ref.book && now.chapter === d.ref.chapter;
    // ("Can you give me Matthew chapter twenty eight?" then "Verse eighteen?": named as clearly as can be, yet verse
    // eighteen was a card, as Isaiah 60:21 was: New Heritage and Hope Nation, 2026-12-31.)
    if (d.kind === "explicit" && d.confidence >= (d.ref.verseStart === undefined ? CHAPTER_NAMED : CLEAR)) out = null;
    else if (!same) out = d.confidence < CLEAR ? { book: d.ref.book, chapter: d.ref.chapter, from: "unsure" } : null;
    now = d.ref;
  }
  return out;
}

/** A "verse N" in a chapter nobody clearly named: Likely, checked by the AI, not put up by itself. */
export function shakyFollowup(d: Detection, shaky: ShakyChapter | null, text: string): Detection {
  if (d.kind !== "followup" || !shaky || d.confidence <= LIKELY || d.ref.book !== shaky.book || d.ref.chapter !== shaky.chapter) return d;
  // The chapter said again with it ("chapter sixteen verse four") is clear.
  if (/\bchapter\b/i.test(text.slice(d.start, d.end))) return d;
  return shaky.from === "unsure" || TURNS_TO.test(text) ? { ...d, confidence: LIKELY } : d;
}

/** Going back to the passage read before: "Look at that text again. Let's see verse fifteen". */
const THAT_TEXT = /\b(?:that|the|our|this|first|main)\s+(?:text|scripture|passage)\s+again\b|\b(?:back\s+to|return\s+to)\s+(?:that|the|our|first|main)\s+(?:text|scripture|passage)\b/i;

/**
 * "That text again… verse fifteen" with other chapters named lately: which
 * text he means isn't said. At New Heritage (2026-12-31) it was Exodus 33,
 * and Jeremiah 33:15 went up, named in between. Likely: a card, for the
 * moment it takes him to name it.
 */
export function thatTextAgain(d: Detection, text: string, recent: [book: number, chapter: number][] | undefined): Detection {
  if (d.kind !== "followup" || d.confidence <= LIKELY || !THAT_TEXT.test(text.slice(0, d.start))) return d;
  const others = (recent ?? []).some(([book, chapter]) => book !== d.ref.book || chapter !== d.ref.chapter);
  return others ? { ...d, confidence: LIKELY } : d;
}
