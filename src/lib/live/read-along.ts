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
