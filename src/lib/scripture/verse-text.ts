// Recognising scripture from its words, not its reference: a congregation
// reading Psalm 91 aloud, or a preacher quoting "the blood that speaketh
// better things than that of Abel" without saying where it is.
//
// Every verse is indexed by its word triples ("dwell in the", "in the secret",
// "the secret place"), like the song matcher, but packed into one sorted
// array of numbers: about 800,000 triples for a whole Bible in a few
// megabytes, which a media-desk PC can hold and search in a millisecond.
// Rare phrases count for more than common ones ("and the lord" is in
// hundreds of verses), and the passage on screen is preferred, so a reading
// is followed verse by verse.

import { words } from "@/lib/songs/matcher";
import type { Translation } from "./bible";

/** Verse ids fit in 15 bits (the Bible has 31,102 verses). */
const ID_SPACE = 32768;
/** Phrases found in more verses than this say nothing about which one. */
const TOO_COMMON = 300;
/** In this many verses of the passage being read, a phrase is its refrain. */
const REFRAIN = 3;

export interface VerseHit {
  book: number;
  chapter: number;
  verse: number;
  score: number;
  /** Matching phrases, not counting repeats. */
  phrases: number;
  /** …of which made only of everyday words ("come to an end"): they could be anyone talking. */
  plain: number;
  /** Clearly this verse, and clearly not another one. */
  confident: boolean;
}

const pause = () => new Promise((r) => setTimeout(r, 0));
/** Sorted in runs this long, then merged: each step a few milliseconds. */
const RUN = 50_000;

/** Sorts numbers in pieces, pausing between them when `pausing`, so nothing else waits long. */
async function sortInPieces(a: Float64Array<ArrayBuffer>, pausing: boolean): Promise<Float64Array<ArrayBuffer>> {
  const n = a.length;
  for (let i = 0; i < n; i += RUN) {
    a.subarray(i, Math.min(i + RUN, n)).sort();
    if (pausing) await pause();
  }
  let src = a;
  let dst = new Float64Array(n);
  for (let width = RUN; width < n; width *= 2) {
    for (let lo = 0; lo < n; lo += 2 * width) {
      const mid = Math.min(lo + width, n);
      const hi = Math.min(lo + 2 * width, n);
      let i = lo;
      let j = mid;
      let k = lo;
      while (i < mid && j < hi) dst[k++] = src[i] <= src[j] ? src[i++] : src[j++];
      while (i < mid) dst[k++] = src[i++];
      while (j < hi) dst[k++] = src[j++];
      if (pausing) await pause();
    }
    [src, dst] = [dst, src];
  }
  return src;
}

/** FNV-1a, 32-bit. Collisions only add a little noise to rare scores. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// Declarations personalise scripture ("because I have set my love upon him"
// for "because he hath set his love upon me"), and people say "has" and
// "walks" where the KJV says "hath" and "walketh". Both sides are read with
// every pronoun the same and old verb endings smoothed, so the wording
// still lines up.
const PRONOUNS = new Set([
  "i", "me", "my", "mine", "myself", "he", "him", "his", "himself", "she", "her", "hers",
  "you", "your", "yours", "yourself", "thou", "thee", "thy", "thine", "ye", "we", "us", "our", "ours", "they", "them", "their",
]);
const OLD_FORMS: Record<string, string> = { hath: "has", hast: "has", doth: "does", dost: "does", shalt: "shall", wilt: "will", art: "are", saith: "says" };

/** A word read the same way in a verse and in speech (pronouns alike, "hath" as "has"). */
export function normWord(w: string): string {
  return norm(w);
}

function norm(w: string): string {
  if (PRONOUNS.has(w)) return "~";
  const old = OLD_FORMS[w];
  if (old) return norm(old);
  if (w.length > 5 && w.endsWith("eth")) return w.slice(0, -3);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

/** A verse's (or what was heard's) words, read the same way on both sides. */
export const verseWords = (text: string) => words(text).map(norm);

// Everyday English, as norm() leaves it. A phrase of only these words says
// little that a sermon about anything wouldn't ("come to an end", "write it
// down"), however rare it is in the Bible.
const EVERYDAY = new Set(
  ("~ a an the and or but if so as at by for from in into of on onto to up down out off over with without about after before " +
    "is are was were be been being am do doe did done have ha had will would shall should can could may might must " +
    "not no yes all any some every each one two thing way time day year month week end come go going get got make made take " +
    "give put say said see look know think want let just now then there here this that what which who when where why how " +
    "more most much many very well good new old first last long little right too also only even still back again")
    .split(" "),
);

const triples = (w: string[]) => {
  const out: number[] = [];
  for (let i = 0; i + 2 < w.length; i++) out.push(hash(`${w[i]} ${w[i + 1]} ${w[i + 2]}`));
  return out;
};

/** The phrases (word triples) in a text, read the same way as the index reads verses. */
export const phrasesOf = (text: string): number[] => triples(verseWords(text));

export class VerseTextIndex {
  /** Sorted: phrase hash * ID_SPACE + verse id. */
  private entries: Float64Array;
  /** Verse id -> book, chapter, verse (8 bits each). */
  private refs: Uint32Array;

  private constructor(entries: Float64Array, refs: Uint32Array) {
    this.entries = entries;
    this.refs = refs;
  }

  /**
   * Builds the index for one translation. Yields to the browser every so
   * often, so building never freezes the console.
   */
  /**
   * Built in the background while the console runs, so in short slices:
   * a verse being sent never waits behind it. 300 verses is a few
   * milliseconds; the sort goes in pieces too (2026-11-19: a slice of 2,000
   * took 38 ms, the sort another 100 or more, on a fast computer).
   */
  static async build(t: Translation, yieldEvery = 300): Promise<VerseTextIndex> {
    const refs: number[] = [];
    const parts: number[] = [];
    let since = 0;
    for (let b = 0; b < t.books.length; b++) {
      const chapters = t.books[b] ?? [];
      for (let c = 0; c < chapters.length; c++) {
        let carry: string[] = [];
        const verses = chapters[c] ?? [];
        for (let v = 0; v < verses.length; v++) {
          if (!verses[v] || refs.length >= ID_SPACE) continue;
          // The same paragraph in each verse (The Message, printed in paragraphs): indexed once, at its
          // first verse, which shows the block (bible.ts mergedAt). Indexed under every verse, none of
          // them was sure: 19 of 50 well-known verses quoted were found (2026-12-11).
          if (v > 0 && verses[v] === verses[v - 1]) continue;
          const id = refs.length;
          refs.push((b << 16) | ((c + 1) << 8) | (v + 1));
          const w = verseWords(verses[v]);
          // The last words of the verse before join this one's first, so a
          // phrase read across the two still counts for the new verse.
          for (const h of new Set(triples([...carry, ...w]))) parts.push(h * ID_SPACE + id);
          carry = w.slice(-2);
          if (++since >= yieldEvery) {
            since = 0;
            await new Promise((r) => setTimeout(r, 0));
          }
        }
      }
    }
    const entries = await sortInPieces(Float64Array.from(parts), yieldEvery !== Infinity);
    return new VerseTextIndex(entries, Uint32Array.from(refs));
  }

  /**
   * The index as bytes, to keep in the browser (lib/scripture/index-store.ts):
   * the two lengths, then the entries, then the verse references.
   */
  toBytes(): ArrayBuffer {
    const buf = new ArrayBuffer(8 + this.entries.byteLength + this.refs.byteLength);
    const head = new Uint32Array(buf, 0, 2);
    head[0] = this.entries.length;
    head[1] = this.refs.length;
    new Float64Array(buf, 8, this.entries.length).set(this.entries);
    new Uint32Array(buf, 8 + this.entries.byteLength, this.refs.length).set(this.refs);
    return buf;
  }

  /** An index kept by toBytes, or null when the bytes aren't one (cut short, say). */
  static fromBytes(buf: ArrayBuffer): VerseTextIndex | null {
    if (buf.byteLength < 8) return null;
    const [n, m] = new Uint32Array(buf, 0, 2);
    if (buf.byteLength !== 8 + n * 8 + m * 4 || !n || !m) return null;
    return new VerseTextIndex(new Float64Array(buf.slice(8, 8 + n * 8)), new Uint32Array(buf.slice(8 + n * 8)));
  }

  /** Index of the first entry at or after `x`. */
  private lowerBound(x: number): number {
    let lo = 0;
    let hi = this.entries.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this.entries[mid] < x) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  private ref(id: number) {
    const r = this.refs[id];
    return { book: r >>> 16, chapter: (r >>> 8) & 0xff, verse: r & 0xff };
  }

  /**
   * The verse that best matches what was just said (the last ~24 words are
   * used). `near` is the passage on screen or last named: verses in its
   * chapter are preferred, and the next verse of it most of all.
   */
  match(heard: string, near?: { book: number; chapter: number; verse?: number } | null): VerseHit | null {
    const w = verseWords(heard).slice(-24);
    if (w.length < 4) return null;

    const scores = new Map<number, number>();
    const phrases = new Map<number, number>();
    const plains = new Map<number, number>();
    const seen = new Set<number>();
    for (let t = 0; t + 2 < w.length; t++) {
      const h = hash(`${w[t]} ${w[t + 1]} ${w[t + 2]}`);
      if (seen.has(h)) continue;
      seen.add(h);
      const from = this.lowerBound(h * ID_SPACE);
      const to = this.lowerBound((h + 1) * ID_SPACE);
      const n = to - from;
      if (!n || n > TOO_COMMON) continue;
      // A refrain of the passage being read ("for his mercy endureth for
      // ever", in every verse of Psalm 136) can't say which verse it is:
      // only the rest of the line can. Hope Nation, 2026-11-15, read Psalm
      // 136 as call and response and the console fell behind at verse 3.
      if (near) {
        let inChapter = 0;
        for (let e = from; e < to && inChapter < REFRAIN; e++) {
          const r = this.ref(this.entries[e] - h * ID_SPACE);
          if (r.book === near.book && r.chapter === near.chapter) inChapter++;
        }
        if (inChapter >= REFRAIN) continue;
      }
      const weight = 1 / Math.log2(2 + n);
      const plain = EVERYDAY.has(w[t]) && EVERYDAY.has(w[t + 1]) && EVERYDAY.has(w[t + 2]);
      for (let i = from; i < to; i++) {
        const id = this.entries[i] - h * ID_SPACE;
        scores.set(id, (scores.get(id) ?? 0) + weight);
        phrases.set(id, (phrases.get(id) ?? 0) + 1);
        if (plain) plains.set(id, (plains.get(id) ?? 0) + 1);
      }
    }
    if (!scores.size) return null;

    let best: { id: number; s: number } | null = null;
    for (const [id, raw] of scores) {
      let s = raw;
      if (near) {
        const r = this.ref(id);
        if (r.book === near.book && r.chapter === near.chapter) {
          s *= 1.6;
          if (near.verse !== undefined && (r.verse === near.verse || r.verse === near.verse + 1)) s *= 1.25;
        }
      }
      if (!best || s > best.s) best = { id, s };
    }
    if (!best) return null;
    const at = this.ref(best.id);

    // The strongest other candidate, not counting this verse's neighbours
    // (a phrase read across two verses matches both).
    let runnerUp = 0;
    for (const [id, s] of scores) {
      const r = this.ref(id);
      const neighbour = r.book === at.book && r.chapter === at.chapter && Math.abs(r.verse - at.verse) <= 1;
      if (!neighbour && s > runnerUp) runnerUp = s;
    }
    const count = phrases.get(best.id) ?? 0;
    const confident = count >= 3 && best.s >= 1.2 && best.s >= runnerUp * 1.5;
    return { ...at, score: Math.round(best.s * 100) / 100, phrases: count, plain: plains.get(best.id) ?? 0, confident };
  }

  /**
   * How many of `text`'s own three-word phrases are in one verse (two in a
   * row: four of its words in a row). For telling a line that quotes a verse
   * from one that only follows a line that did (recogniseQuote).
   */
  phrasesIn(text: string, verse: { book: number; chapter: number; verse: number }): number {
    const w = verseWords(text);
    const want = (verse.book << 16) | (verse.chapter << 8) | verse.verse;
    let n = 0;
    const seen = new Set<number>();
    for (let t = 0; t + 2 < w.length; t++) {
      const h = hash(`${w[t]} ${w[t + 1]} ${w[t + 2]}`);
      if (seen.has(h)) continue;
      seen.add(h);
      const to = this.lowerBound((h + 1) * ID_SPACE);
      for (let e = this.lowerBound(h * ID_SPACE); e < to; e++) {
        if (this.refs[this.entries[e] - h * ID_SPACE] === want) {
          n++;
          break;
        }
      }
    }
    return n;
  }
}

// ---------------------------------------------------------------------------
// What to do with a verse recognised from its words: the console's decision,
// kept here so it can be tested on real services.

export interface Passage {
  book: number;
  chapter: number;
}

/** Where the words may be from, as the console knows it. */
export interface QuotePlaces {
  /** The verse on screen. */
  current: (Passage & { verse: number }) | null;
  /** The chapter last named, with nothing (or something else) on screen. */
  named: Passage | null;
  /** Chapters on screen in the last few minutes, latest first. */
  recent: Passage[];
  /**
   * A verse just named that doesn't exist: "Psalm one thirty eight verse
   * twenty three says, search me, O God, and know my heart" (Hope Nation,
   * 2026-11-15; Psalm 138 has 8 verses). The same verse in the chapter next
   * to it, quoted, is the one meant.
   */
  misspoke?: (Passage & { verse: number }) | null;
  /**
   * A chapter just named on its own, no verse: "Psalm ninety five, we enter
   * His gates with thanksgiving" (Harvesting Faith, 2026-11-18) is Psalm
   * 100:4. A verse of another chapter of the same book, clearly quoted, is
   * the one meant.
   */
  misnamed?: Passage | null;
  /** The day's scriptures (lib/scripture/plan.ts): a verse of them read aloud is clear. */
  planned?: (Passage & { verseStart?: number; verseEnd?: number })[];
}

/** Reading on from the verse on screen: how far ahead the next line read may be. */
export const READ_ON_VERSES = 2;
/** A jump within the chapter on screen (back, or further ahead) goes up unasked only with this much of the verse heard. */
export const QUOTE_JUMP_PHRASES = 6;
/** Back to a chapter that was up in the last few minutes: this much of the verse heard. */
export const QUOTE_BACK_PHRASES = 4;
/**
 * A verse from anywhere else is offered only with this many of its phrases
 * heard that aren't everyday English. "…before the month of November come
 * to an end" offered Psalm 7:9 during an offering, and it was clicked.
 */
export const QUOTE_ELSEWHERE_PHRASES = 2;

const samePlace = (a: Passage | null | undefined, b: Passage) => !!a && a.book === b.book && a.chapter === b.chapter;

/** The places to look first, nearest first: the passage in hand, then the chapters up lately (at most four). */
export function quotePlaces({ current, named, recent, misspoke, planned }: QuotePlaces): (Passage & { verse?: number })[] {
  const out: (Passage & { verse?: number })[] = [];
  const beside = misspoke ? [{ ...misspoke, chapter: misspoke.chapter + 1 }, { ...misspoke, chapter: misspoke.chapter - 1 }].filter((p) => p.chapter >= 1) : [];
  for (const p of [...beside, current, named, ...recent]) {
    if (p && !out.some((o) => samePlace(o, p)) && out.length < 4) out.push(p);
  }
  // The day's passages too, after those.
  for (const p of planned ?? []) if (!out.some((o) => samePlace(o, p)) && out.length < 8) out.push({ book: p.book, chapter: p.chapter });
  return out;
}

/** In one of the day's passages (a chapter planned takes any of its verses). */
function inPlanned(hit: VerseHit, planned: QuotePlaces["planned"]): boolean {
  return (planned ?? []).some((p) => p.book === hit.book && p.chapter === hit.chapter && (p.verseStart === undefined || (hit.verse >= p.verseStart && hit.verse <= (p.verseEnd ?? p.verseStart))));
}

/**
 * A quote in another translation's wording shows in that one only when it
 * matches clearly better than the one on screen: most verses read alike in
 * several (John 11:35), and those stay as they are.
 */
export const OTHER_WORDING = 1.25;

/**
 * The verse `heard` is, from the wording of each translation listened for
 * (the one on screen first), and which translation's wording it is: the one
 * on screen's unless another's matches clearly better (OTHER_WORDING).
 */
export function bestQuote(indexes: { index: VerseTextIndex; id: string }[], heard: string, places: QuotePlaces): { hit: VerseHit; translation: string } | null {
  const near = quotePlaces(places);
  let found: { hit: VerseHit; translation: string } | null = null;
  let ownScore = 0;
  indexes.forEach(({ index, id }, i) => {
    let best: VerseHit | null = null;
    for (const place of near) {
      const h = index.match(heard, place);
      if (h?.confident && (!best || h.score > best.score)) best = h;
    }
    if (!best) return;
    const b: VerseHit = best;
    if (i === 0) ownScore = b.score;
    const bar = i === 0 ? 0 : Math.max(found?.hit.score ?? 0, ownScore * OTHER_WORDING);
    if (!found || b.score > bar) found = { hit: b, translation: id };
  });
  return found;
}

/** Words of the line before that go with the line being heard. */
const BEFORE_WORDS = 6;

/**
 * What to match a verse against: the line being heard, with only the end of
 * the line before it (a phrase can run across the two). The whole line
 * before outweighed the new one when it was read in the same translation:
 * Hope Nation's Psalm 91 in the NKJV matched the verse before each time,
 * and a reading followed by its words ran a line behind (2026-11-20).
 */
export function withLineBefore(before: string, now: string): string {
  const tail = before.split(/\s+/).filter(Boolean).slice(-BEFORE_WORDS).join(" ");
  return tail ? `${tail} ${now}` : now;
}

/**
 * The verse `heard` is and how sure: bestQuote, then quoteConfidence. A
 * verse matched only in another translation's wording than the one on
 * screen (the first) counts when it's Clear: that wording is there to catch
 * an exact quote, and modern wording is close to everyday speech, so a
 * Likely match in it is mostly noise ("Rock." matched 2 Corinthians 4:6 in
 * the NLT, "I will overdo it" 1 Samuel 20:4 in the NIV, replaying every
 * church's services on 2026-11-20).
 */
export function recogniseQuote(
  indexes: { index: VerseTextIndex; id: string }[],
  heard: string,
  places: QuotePlaces,
  line?: string,
): { hit: VerseHit; translation: string; confidence: 0.9 | 0.75 | 0.7 } | null {
  const found = bestQuote(indexes, heard, places);
  if (!found) return null;
  const confidence = quoteConfidence(found.hit, places);
  const result = found.translation === indexes[0]?.id || confidence === 0.9 ? (confidence === null ? null : { ...found, confidence }) : otherWording(indexes, heard, places);
  return result && line !== undefined ? ownWords(indexes, result, line, places) : result;
}

/** Another translation's match, not Clear: the one on screen's own, if it has one. */
function otherWording(indexes: { index: VerseTextIndex; id: string }[], heard: string, places: QuotePlaces) {
  const own = indexes.length > 1 ? bestQuote(indexes.slice(0, 1), heard, places) : null;
  const ownConfidence = own ? quoteConfidence(own.hit, places) : null;
  return own && ownConfidence !== null ? { ...own, confidence: ownConfidence } : null;
}

/** The line's own words in a row (as phrases) that a quote needs: 4 words; 5 for Clear, unless it's the verse already up read on. */
export const QUOTE_OWN_PHRASES = 2;
export const QUOTE_CLEAR_OWN_PHRASES = 3;

/**
 * A verse matched with the end of the line before needs the line itself to
 * carry it. Replaying 30 sermons from YouTube (2026-11-29), 511 of 799
 * "Likely" quotes were the next line after a real one ("Come on now.", "What
 * does that mean?") matching through the words carried over; four of the
 * verse's words in a row in the line itself removed 479 of them. Clear also
 * needs five, unless the verse is the one up (a verse read across two
 * captions: "The Lord is my shepherd." | "I shall not want.").
 */
function ownWords<T extends { hit: VerseHit; translation: string; confidence: 0.9 | 0.75 | 0.7 }>(indexes: { index: VerseTextIndex; id: string }[], q: T, line: string, places: QuotePlaces): T | null {
  const index = indexes.find((x) => x.id === q.translation)?.index ?? indexes[0]?.index;
  if (!index) return q;
  const own = index.phrasesIn(line, q.hit);
  if (own < QUOTE_OWN_PHRASES) return null;
  const up = places.current && samePlace(places.current, q.hit) && q.hit.verse === places.current.verse;
  if (q.confidence === 0.9 && own < QUOTE_CLEAR_OWN_PHRASES && !up) return { ...q, confidence: 0.75 };
  return q;
}

/**
 * How sure the console may be that a recognised verse is what's being
 * read, as a confidence: 0.9 ("Clear"); 0.75 ("Likely", in the chapter up
 * or one just shown); 0.7 ("Likely", from anywhere else); null is not
 * worth offering. With Auto on, only "Clear" goes up by itself; "Likely"
 * is a card (lib/live/auto-show.ts).
 *
 * Replayed over every church's services to 2026-11-18: of the "Likely"
 * ones, about 9 in 10 in a chapter up or just shown were right, against
 * about 2 in 3 from elsewhere (mostly lines of a prayer that share a
 * phrase with a verse).
 *
 * Reading on from the verse on screen is the common case and the safe
 * one. A jump further into the chapter, or back, on a few phrases is more
 * often a garbled line than a jump (at a real service, "Then Pharaoh said
 * to Joseph, I am about to…" put verse 44 up over 41), so that needs more
 * of the verse heard; so does going back to a chapter that was up earlier
 * (the sermon's text, after a verse quoted from elsewhere). The chapter
 * named with nothing up yet is being turned to: any verse of it.
 */
export function quoteConfidence(hit: VerseHit, { current, named, recent, misspoke, misnamed, planned }: QuotePlaces): 0.9 | 0.75 | 0.7 | null {
  // One of the day's scriptures, read: the preacher was always going to.
  if (inPlanned(hit, planned)) return 0.9;
  // The verse a preacher named wrongly, by a chapter: the one meant.
  if (misspoke && hit.book === misspoke.book && hit.verse === misspoke.verse && Math.abs(hit.chapter - misspoke.chapter) === 1) return 0.9;
  // A chapter named wrongly, its verse quoted from another chapter of the book.
  if (misnamed && hit.book === misnamed.book && hit.chapter !== misnamed.chapter && hit.phrases - hit.plain >= QUOTE_ELSEWHERE_PHRASES) return 0.9;
  if (current && samePlace(current, hit)) {
    const on = hit.verse > current.verse && hit.verse <= current.verse + READ_ON_VERSES;
    return on || hit.phrases >= QUOTE_JUMP_PHRASES ? 0.9 : 0.75;
  }
  if (samePlace(named, hit)) return 0.9;
  const back = recent.some((r) => samePlace(r, hit));
  if (back && hit.phrases >= QUOTE_BACK_PHRASES) return 0.9;
  if (back) return 0.75;
  // Not offered at all: too little of a verse from nowhere near.
  return hit.phrases - hit.plain >= QUOTE_ELSEWHERE_PHRASES ? 0.7 : null;
}
