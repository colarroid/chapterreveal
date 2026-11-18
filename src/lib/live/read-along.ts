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

/**
 * Reading on without stopping, a verse goes up as the one on screen nears its
 * end; a reader who stopped part way (to explain it) waits for the next
 * verse's opening words instead (VerseStart, below). Read straight through, a
 * verse takes no longer than this much per word, and a little more.
 */
export const FLOW_MS_PER_WORD = 700;
export const FLOW_SLACK_MS = 4000;
/** Of the latest STRAY_OF words heard, this many not in the verse (or the one before) mean the reader stopped reading it. */
const STRAY_OF = 8;
const STRAYS = 4;

/**
 * Whether a verse of `words` words, its reading begun `elapsedMs` ago, was
 * read straight through: the reading of the passage is flowing, so the next
 * verse can go up before the reader starts it.
 */
export function readStraightThrough(words: number, elapsedMs: number): boolean {
  return elapsedMs <= words * FLOW_MS_PER_WORD + FLOW_SLACK_MS;
}

/** Words a verse often opens with that readers drop or change ("And He said…" read as "He said…"): left out of its opening. */
const FILLER = new Set(["and", "but", "for", "then", "so", "now", "therefore", "behold", "verily", "also", "moreover", "furthermore"]);
/** How many of the next verse's opening words, heard in order, mean the reader has started it. */
const OPENING = 4;
/** Only the end of what's heard counts: the words the reader is saying now. */
const RECENT = 10;

/**
 * The next verse of a passage, started. A preacher often stops after a verse
 * to explain it (Hope Nation, 2026-11-08, read Matthew 6:24-34 that way), so
 * the next verse goes up when its opening words are heard, not as the one on
 * screen ends.
 *
 * Readers drop the "And" or "But" a verse opens with, and the transcriber
 * mishears a small word: on 2026-11-18 "And He said to the man" was read
 * "He said to the man", and "But we know that the law" heard as "But we know
 * what the law" and "So we know that the law", and the reading never moved
 * on. So the opening leaves those words out, and one word of it may be off.
 */
export class VerseStart {
  private readonly opening: string[];
  /** Words the opening shares with the verse before: the one after them must be heard as it is. */
  private readonly shared: number;

  /**
   * `previous`: the verse before it. When the two open alike ("To Him who…",
   * nearly every verse of Psalm 136), the words they share say nothing: the
   * opening heard has to reach the first one that differs.
   */
  constructor(text: string, previous?: string) {
    const strip = (ws: string[]) => {
      let i = 0;
      while (i < ws.length - 1 && FILLER.has(ws[i])) i++;
      return ws.slice(i);
    };
    const w = strip(verseWords(text));
    let shared = 0;
    if (previous) {
      const p = strip(verseWords(previous));
      while (shared < w.length && shared < p.length && same(w[shared], p[shared])) shared++;
    }
    this.shared = shared;
    this.opening = w.slice(0, Math.min(Math.max(OPENING, shared + 1), w.length));
  }

  /** Whether the latest words heard include the verse's opening words, in order (one of them may be off). */
  heard(text: string): boolean {
    const o = this.opening;
    if (o.length < 3) return o.length === 2 && this.exact(text);
    const h = verseWords(text).slice(-RECENT);
    const key = Math.min(this.shared, o.length - 1);
    // The opening's last word may not be said yet: it counts as the one off.
    for (let i = 0; i + o.length - 1 <= h.length; i++) {
      // Where the verses part (or the opening's first word): heard as it is.
      if (i + key >= h.length || !same(o[key], h[i + key]) || !same(o[0], h[i])) continue;
      let off = 0;
      for (let k = 0; k < o.length && off <= 1; k++) if (i + k >= h.length || !same(o[k], h[i + k])) off++;
      if (off <= 1) return true;
    }
    return false;
  }

  /** A two-word opening: both, as they are. */
  private exact(text: string): boolean {
    const h = verseWords(text).slice(-RECENT);
    for (let i = 0; i + 2 <= h.length; i++) if (same(this.opening[0], h[i]) && same(this.opening[1], h[i + 1])) return true;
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

/**
 * Following the reading of a passage, from the verse on screen: how many
 * verses to move on when the reader's words arrive (0, 1 or 2).
 *
 * - Read straight through as part of a flowing reading (`flowing`: it went
 *   up because the one before it was read), the next verse goes up as the
 *   reader nears this one's end.
 * - Otherwise (the first verse of the passage, or one the reader stopped part
 *   way through, to explain it), once this one is read, the next goes up when
 *   the reader starts it: a verse being explained stays on screen.
 * - A garbled line can hide a verse's start: the one after it starting moves on two.
 *
 * Stopped part way: too long on it for a straight reading, or words heard
 * that aren't the verse's (an explanation). Explaining can echo the verse's
 * own end ("he holds my head high" for "the lifter up of mine head"), which
 * on its own would read as the verse finished.
 */
export class FollowReading {
  private readonly trackers: ReadAlong[];
  private readonly next: VerseStart;
  private readonly skip: VerseStart | null;
  private readonly words: number;
  private read = false;
  /** The verse's words and the one before's (still being finished as this one goes up), as they sound. */
  private readonly own: Set<string>;
  private stopped = false;

  constructor(
    now: string,
    after: string,
    afterThat: string | null,
    private readonly flowing: boolean,
    private readonly since: number,
    before: string | null = null,
  ) {
    // Read once its end is heard, or the end before a refrain the congregation answers with.
    this.trackers = [new ReadAlong(now), new ReadAlong(withoutRefrain(now, after))];
    // Verses that open alike count as started at the first word that differs.
    this.next = new VerseStart(after, now);
    this.skip = afterThat ? new VerseStart(afterThat, after) : null;
    this.words = now.split(/\s+/).filter(Boolean).length;
    this.own = new Set([...verseWords(now), ...(before ? verseWords(before) : [])].flatMap((w) => [w, soundKey(w)]));
  }

  heard(text: string, at: number): 0 | 1 | 2 {
    // Several of the latest words not the verse's: the reader stopped to talk about it.
    const latest = verseWords(text).slice(-STRAY_OF);
    if (latest.filter((w) => !this.own.has(w) && !this.own.has(soundKey(w))).length >= STRAYS) this.stopped = true;
    if (!this.read && this.trackers.some((t) => t.heard(text))) this.read = true;
    const onTime = this.flowing && !this.stopped && readStraightThrough(this.words, at - this.since);
    if (this.read && (onTime || this.next.heard(text))) return 1;
    if (this.skip?.heard(text)) return 2;
    return 0;
  }
}

