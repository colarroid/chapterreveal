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

import { EVERYDAY, verseWords } from "@/lib/scripture/verse-text";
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

  /** Whether the reading of the verse has begun (it has moved through it at least once). */
  get begun(): boolean {
    return this.moves > 0;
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

/** Of the latest STRAY_OF words heard, this many not in the verse (or the one before) mean the reader stopped reading it. */
const STRAY_OF = 8;
const STRAYS = 4;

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
 * - The next verse goes up as the reader reaches this one's second-to-last
 *   word, so it's there as they start it: the first verse of the passage too.
 * - A reader who stops part way through a verse to explain it keeps it on
 *   screen: once they've said words that aren't the verse's, reaching its
 *   end no longer moves on (explaining can echo the verse's own end, "he
 *   holds my head high" for "the lifter up of mine head"); the next goes up
 *   when they start reading it.
 * - A garbled line can hide a verse's start: the one after it starting moves on two.
 */
export class FollowReading {
  private readonly trackers: ReadAlong[];
  private readonly next: VerseStart;
  private readonly skip: VerseStart | null;
  private read = false;
  /** The verse's words and the one before's (still being finished as this one goes up), as they sound. */
  private readonly own: Set<string>;
  private stopped = false;

  constructor(now: string, after: string, afterThat: string | null, before: string | null = null) {
    // Read once its end is heard, or the end before a refrain the congregation answers with.
    this.trackers = [new ReadAlong(now), new ReadAlong(withoutRefrain(now, after))];
    // Verses that open alike count as started at the first word that differs.
    this.next = new VerseStart(after, now);
    this.skip = afterThat ? new VerseStart(afterThat, after) : null;
    this.own = new Set([...verseWords(now), ...(before ? verseWords(before) : [])].flatMap((w) => [w, soundKey(w)]));
  }

  heard(text: string): 0 | 1 | 2 {
    // Once the reading has begun, several of the latest words not the verse's:
    // the reader stopped to talk about it. (Before it, "let's read it together,
    // church" is only the way in.)
    const latest = verseWords(text).slice(-STRAY_OF);
    if (this.trackers.some((t) => t.begun) && latest.filter((w) => !this.own.has(w) && !this.own.has(soundKey(w))).length >= STRAYS) this.stopped = true;
    const reached = this.trackers.some((t) => t.heard(text));
    if (!this.read && reached) this.read = true;
    // At the second-to-last word, unless the reader stopped to explain it: then when the next is started.
    if ((reached && !this.stopped) || (this.read && this.next.heard(text))) return 1;
    if (this.skip?.heard(text)) return 2;
    return 0;
  }
}


/** Words lined up from a point in a verse: how many, how many aren't everyday words, how many the verse on screen doesn't have. */
interface LineUp {
  hits: number;
  strong: number;
  own: number;
  off: number;
}

/**
 * The words heard from `h[i]` against the verse's from `v[k]`, in order, one
 * of them off at most (misheard, dropped or added). `enough` ends it.
 */
function lineUp(h: string[], i: number, v: string[], k: number, notOwn: Set<string>, enough: (l: LineUp) => boolean): boolean {
  const l: LineUp = { hits: 0, strong: 0, own: 0, off: 0 };
  const hit = (w: string) => {
    l.hits++;
    if (!PLAIN.has(w)) l.strong++;
    if (!notOwn.has(w) && !notOwn.has(soundKey(w))) l.own++;
  };
  for (let j = i; j < h.length && k < v.length; j++) {
    if (same(h[j], v[k])) hit(v[k++]);
    else {
      if (++l.off > 1) return false;
      // A word of the verse dropped; else one added; else one misheard.
      if (k + 1 < v.length && same(h[j], v[k + 1])) {
        hit(v[k + 1]);
        k += 2;
      } else if (!(j + 1 < h.length && same(h[j + 1], v[k]))) k++;
    }
    if (enough(l)) return true;
  }
  return false;
}

/** Words that say nothing about which verse it is. */
const PLAIN = new Set([...EVERYDAY, ..."it its unto upon such as these those say".split(" ").flatMap((w) => verseWords(w))]);

const sounds = (text: string) => new Set(verseWords(text).flatMap((w) => [w, soundKey(w)]));

/** The verse up counts as read with this much of it heard. */
const READ_SHARE = 0.55;
/** Its words are looked for in this many of the latest heard. */
const READ_WITHIN = 60;
/** The next verse's opening is looked for in the latest words only. */
const NOW_WORDS = 16;
/** Of the words heard before the verse went up, this many may already be the next verse's (put up late). */
const BEFORE_UP = 12;

/**
 * Reading on past the verse named: "Psalm 91" or "John 3:16" read, and the
 * reader carries on. A range is followed to its end (FollowReading); here
 * nobody said there was more, so the screen only moves once the verse up has
 * been read and the next one has clearly been started, never as this one ends
 * (over the 60 days to 2026-12-20 that went a verse too far one time in three).
 *
 * Over the same services, operators moved to the next verse by hand 117 times;
 * City of Christ clicked through most of Psalm 91 (2026-12-20).
 */
export class ReadOn {
  private readonly ends: ReadAlong[];
  private readonly words: Set<string>;
  private readonly all: Set<string>;
  private readonly opening: string[];
  private base: number | null = null;
  private ended = false;

  /** `again`: gone back to, or put up again: only what's said from now on counts. */
  constructor(
    now: string,
    next: string,
    private readonly again = false,
  ) {
    this.ends = [new ReadAlong(now), new ReadAlong(withoutRefrain(now, next))];
    this.words = new Set(verseWords(now));
    this.all = sounds(now);
    let o = verseWords(next);
    while (o.length > OPENING && FILLER.has(o[0])) o = o.slice(1);
    this.opening = o.slice(0, 8);
  }

  /** `recent`: the latest words heard, the line so far included. `total`: how many there have been in all. */
  heard(recent: string[], total: number): boolean {
    this.base ??= total;
    const since = Math.max(0, total - this.base) + (this.again ? 0 : BEFORE_UP);
    const latest = (n: number) => verseWords(recent.slice(Math.max(0, recent.length - n)).join(" "));
    const h = latest(Math.min(NOW_WORDS, since));
    if (since > 0 && this.ends.map((e) => e.heard(h.join(" "))).some(Boolean)) this.ended = true;
    if (!this.started(h)) return false;
    if (this.ended) return true;
    const said = new Set(latest(this.again ? Math.min(READ_WITHIN, since) : READ_WITHIN).flatMap((w) => [w, soundKey(w)]));
    let n = 0;
    for (const w of this.words) if (said.has(w) || said.has(soundKey(w))) n++;
    return this.words.size > 0 && n / this.words.size >= READ_SHARE;
  }

  /** The next verse's opening among `h`, with a word the verse up doesn't have. */
  private started(h: string[]): boolean {
    const o = this.opening;
    const enough = (l: LineUp) => l.own >= 1 && ((l.off === 0 && l.hits >= 4 && l.strong >= 1) || (l.hits >= 5 && l.strong >= 2) || (l.off === 0 && l.hits >= 3 && l.hits === o.length));
    for (let i = 0; i < h.length; i++) if (same(h[i], o[0]) && lineUp(h, i, o, 0, this.all, enough)) return true;
    // Its first word lost.
    for (let i = 0; i < h.length; i++) if (o.length > 4 && same(h[i], o[1]) && lineUp(h, i, o, 1, this.all, (l) => l.off === 0 && l.own >= 1 && l.hits >= 4 && l.strong >= 2)) return true;
    return false;
  }
}

/**
 * Whether the latest words say the verse, from anywhere in it: a verse named
 * in a list and then quoted ("John one twelve said, as many as received him…",
 * City of Christ, 2026-12-17). `up`: the verse on screen, whose words don't count.
 */
export function saysVerse(heard: string, verse: string, up = ""): boolean {
  const h = verseWords(heard).slice(-NOW_WORDS);
  const v = verseWords(verse);
  const not = sounds(up);
  const enough = (l: LineUp) => l.own >= 2 && l.strong >= 2 && l.hits >= (l.off ? 5 : 4);
  for (let i = 0; i + 3 < h.length; i++) for (let k = 0; k + 3 < v.length; k++) if (same(h[i], v[k]) && lineUp(h, i, v, k, not, enough)) return true;
  return false;
}
