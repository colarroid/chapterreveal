// Reading along: a range named ("Matthew 3:13-15") goes up one verse at a
// time, and the next verse goes up as the reader reaches the second-to-last
// word of the one on screen, so it's there before they start it.
//
// Where the reader is inside the verse is found from the last two words
// heard, matched to the verse's words in order (a misheard word that sounds
// the same still counts, and "hath" or "my" match "has" or "his", as
// verse-text.ts reads them). The reading only moves forward, a little at a
// time, so a phrase that comes twice in a verse, or the reference itself
// being said, can't make it jump to the end.

import { verseWords } from "@/lib/scripture/verse-text";
import { soundKey } from "@/lib/songs/matcher";

/** How far ahead (in words) one update may move the reading: a reader doesn't skip half a verse. */
const MAX_STEP = 12;
/** A verse this short only needs its end heard. */
const SHORT = 5;
/** Words heard in order that place the reading on their own (a slow connection can deliver a whole line at once). */
const RUN = 6;
const RUN_MATCH = 4;

const same = (a: string, b: string) => a === b || (a.length > 2 && b.length > 2 && soundKey(a) === soundKey(b));

export class ReadAlong {
  private readonly words: string[];
  /** The last word of the verse heard so far (-1: none yet). */
  private reached = -1;
  /** How many times the reading has moved: once at the end isn't enough to be a reading. */
  private moves = 0;

  constructor(text: string) {
    this.words = verseWords(text);
  }

  /** Whether the reading has reached the verse's second-to-last word. */
  get nearEnd(): boolean {
    const n = this.words.length;
    if (n === 0) return false;
    return this.reached >= Math.max(0, n - 2) && (this.moves >= 2 || n <= SHORT);
  }

  /** What's being heard now (the line so far); true once the reading is near the end. */
  heard(text: string): boolean {
    const h = verseWords(text);
    const w = this.words;
    if (h.length < 2 || w.length < 2) return this.nearEnd;
    const [a, b] = [h[h.length - 2], h[h.length - 1]];
    // The first place, from where the reading is now, where the last two
    // words heard sit side by side in the verse: a small step on, or any
    // distance when the last several words heard line up with it in order
    // (a line delivered all at once).
    for (let j = Math.max(1, this.reached); j < w.length; j++) {
      if (!(same(a, w[j - 1]) && same(b, w[j]))) continue;
      const run = this.run(h, j);
      if (this.reached >= 0 && j - this.reached > MAX_STEP && run < RUN_MATCH) continue;
      if (j > this.reached) {
        this.reached = j;
        this.moves += run >= RUN_MATCH ? 2 : 1;
      }
      break;
    }
    return this.nearEnd;
  }

  /** How many of the last RUN words heard match the verse's words ending at `j`, in order. */
  private run(h: string[], j: number): number {
    let n = 0;
    for (let k = 0; k < RUN && h.length - 1 - k >= 0 && j - k >= 0; k++) if (same(h[h.length - 1 - k], this.words[j - k])) n++;
    return n;
  }
}

/** Words a verse often opens with that say little on their own: one more opening word is wanted after them. */
const FILLER = new Set(["and", "but", "for", "then", "so", "now", "the", "a", "and the", "therefore", "behold"]);
/** How many of the next verse's opening words, heard in order, mean the reader has started it. */
const OPENING = 3;
/** Only the end of what's heard counts: the words the reader is saying now. */
const RECENT = 10;

/**
 * The next verse of a passage, started. A preacher often stops after a verse
 * to explain it (Hope Nation, 2026-11-08, read Matthew 6:24-34 that way), so
 * the next verse goes up when its opening words are heard, not as the one on
 * screen ends.
 */
export class VerseStart {
  private readonly opening: string[];

  /**
   * `previous`: the verse before it. When the two open alike ("To Him who…",
   * nearly every verse of Psalm 136), the words they share say nothing: the
   * opening heard has to reach the first one that differs.
   */
  constructor(text: string, previous?: string) {
    const w = verseWords(text);
    let need = OPENING + (FILLER.has(w[0] ?? "") ? 1 : 0);
    if (previous) {
      const p = verseWords(previous);
      let shared = 0;
      while (shared < w.length && shared < p.length && same(w[shared], p[shared])) shared++;
      need = Math.max(need, shared + 1);
    }
    this.opening = w.slice(0, Math.min(need, w.length));
  }

  /** Whether the latest words heard include the verse's opening words, in order. */
  heard(text: string): boolean {
    const o = this.opening;
    if (o.length < 2) return false;
    const h = verseWords(text).slice(-RECENT);
    for (let i = 0; i + o.length <= h.length; i++) if (o.every((w, k) => same(w, h[i + k]))) return true;
    return false;
  }
}

/**
 * A verse without the refrain it shares with the verse after it ("For His
 * mercy endures forever", the end of every verse of Psalm 136): in a reading
 * done as call and response the congregation says the refrain, and the
 * preacher's microphone may never hear it. The verse counts as read once the
 * rest of it is. The whole verse when nothing (or too little) is shared.
 */
export function withoutRefrain(text: string, next: string): string {
  const words = text.trim().split(/\s+/);
  const other = next.trim().split(/\s+/);
  const key = (w: string) => w.toLowerCase().replace(/[^a-z']/g, "");
  let shared = 0;
  while (shared < words.length && shared < other.length && key(words[words.length - 1 - shared]) === key(other[other.length - 1 - shared])) shared++;
  // A real refrain is a few words long, and leaves the verse something of its own.
  if (shared < 3 || words.length - shared < 3) return text;
  return words.slice(0, words.length - shared).join(" ");
}
