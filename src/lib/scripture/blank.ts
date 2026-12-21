// A blank left for the church to fill: "For God so loved the world that he gave his what?", "Iron
// sharpeneth what?", "Neither slumber nor what?". The commonest question preachers ask (over half
// of the Bible questions in 93 services, 2026-12-21), and the Bible answers it itself: the verse
// is found from the words before the blank, and the answer is the words that come next in it.
//
// Nothing is made up: no verse with those words, or two that would answer differently, and there's
// no answer. For a card, never the screen by itself.

import type { Translation } from "./bible";
import { normWord } from "./verse-text";

export interface BlankAnswer {
  /** The words the verse has where the blank is: "only begotten Son". */
  answer: string;
  book: number;
  chapter: number;
  verse: number;
  /** The translation whose words they are. */
  translation: string;
  score: number;
}

export interface Place {
  book: number;
  chapter: number;
  verse?: number;
}

/** A sentence ending in the blank: "…his what?", "…dwells where?". Not a question that opens with one ("What did Paul do?"). */
const BLANK = /([^.!?]*?)\b(?:what|who|whom|where|how many|how much)\s*\?+\s*$/i;
const ASKS = /^\W*(?:(?:so|and|but|now|then|because|okay|alright)\s*,?\s+)*(?:what|why|how|which|who|whom|whose|where|when|is|are|am|was|were|do|does|did|can|could|would|will|shall|should|have|has)\b/i;
/** Words between the verse and the blank that aren't the verse's: "gave his… what", "you have to do what". */
const LEAD_OUT = /\b(?:to\s+do|do|did|does|is\s+called|called|and|a|an|the|as)\s*$/i;

/** What was said before the blank in the last sentence of `line` that has one, or null. */
export function blankIn(line: string): string | null {
  // The last question in the line; what follows it is the church answering, or him answering himself.
  const upTo = line.lastIndexOf("?");
  if (upTo < 0) return null;
  const m = BLANK.exec(line.slice(0, upTo + 1));
  if (!m) return null;
  const said = m[1].trim();
  if (ASKS.test(m[1])) return null;
  return said;
}

const WORD = /[a-z]+(?:['’][a-z]+)*/gi;
/** A word as compared: old forms smoothed (normWord), then its ending off ("loved", "loving": "lov"). */
const stem = (w: string): string => {
  const x = normWord(w.toLowerCase().replace(/’/g, "'"));
  if (x.length > 5 && x.endsWith("ing")) return x.slice(0, -3);
  if (x.length > 4 && x.endsWith("ed")) return x.slice(0, -2);
  if (x.length > 4 && x.endsWith("e")) return x.slice(0, -1);
  return x;
};
const stems = (text: string) => (text.match(WORD) ?? []).map(stem);

/** How much a match on a word this common is worth. */
const worth = (count: number) => 1 / Math.log2(2 + count / 8);
/** Too common to look verses up by ("the", "lord"). */
const ANCHOR_MAX = 4000;
const CONTEXT_WORDS = 12;
/** Enough of the verse said to be sure of it; less for the passage in hand. */
const NEED = 1.15;
const NEED_NEAR = 0.55;
const NEAR = 1.35;
/** Another verse this close that answers differently: no answer. */
const CLEAR = 1.18;

export class BlankFinder {
  private constructor(
    private bible: Translation,
    private ids: Map<string, number>,
    /** Every word of the Bible in order, as its id. */
    private stream: Uint16Array,
    /** Where each verse starts in `stream`, and which it is (book, chapter, verse, 8 bits each). */
    private starts: Uint32Array,
    private refs: Uint32Array,
    /** Each word's places in `stream`: `at` from from[id] to from[id + 1]. */
    private from: Uint32Array,
    private at: Uint32Array,
  ) {}

  get translation() {
    return this.bible.id;
  }

  /** Built in short slices while the console runs, as the quote index is. */
  static async build(t: Translation, yieldEvery = 300): Promise<BlankFinder> {
    const ids = new Map<string, number>();
    const words: number[] = [];
    const starts: number[] = [];
    const refs: number[] = [];
    let since = 0;
    for (let b = 0; b < t.books.length; b++)
      for (let c = 0; c < (t.books[b]?.length ?? 0); c++) {
        const verses = t.books[b]![c] ?? [];
        for (let v = 0; v < verses.length; v++) {
          if (!verses[v] || (v > 0 && verses[v] === verses[v - 1])) continue;
          starts.push(words.length);
          refs.push((b << 16) | ((c + 1) << 8) | (v + 1));
          for (const w of stems(verses[v])) {
            let id = ids.get(w);
            if (id === undefined) ids.set(w, (id = Math.min(ids.size, 65_535)));
            words.push(id);
          }
          if (++since >= yieldEvery) {
            since = 0;
            await new Promise((r) => setTimeout(r, 0));
          }
        }
      }
    starts.push(words.length);
    const stream = Uint16Array.from(words);
    const from = new Uint32Array(ids.size + 1);
    for (const id of stream) from[id + 1]++;
    for (let i = 0; i < ids.size; i++) from[i + 1] += from[i];
    const next = from.slice();
    const at = new Uint32Array(stream.length);
    for (let i = 0; i < stream.length; i++) at[next[stream[i]]++] = i;
    return new BlankFinder(t, ids, stream, Uint32Array.from(starts), Uint32Array.from(refs), from, at);
  }

  private verseOf(pos: number): number {
    let lo = 0;
    let hi = this.starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >>> 1;
      if (this.starts[mid] <= pos) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  /**
   * The answer to the blank after `said` ("for God so loved the world as he gave his"). `near`: the
   * verse on screen, the chapter in hand and those read lately, which count for more.
   */
  answer(said: string, near: Place[] = []): BlankAnswer | null {
    const all = stems(said).slice(-CONTEXT_WORDS);
    if (all.length < 2) return null;
    const known = all.map((w) => this.ids.get(w) ?? -1);
    const count = (id: number) => (id < 0 ? Infinity : this.from[id + 1] - this.from[id]);
    // The rarest of the last few words finds the verses; the ones either side of it settle which.
    let anchor = -1;
    for (let i = Math.max(0, known.length - 5); i < known.length; i++) if (count(known[i]) <= ANCHOR_MAX && (anchor < 0 || count(known[i]) < count(known[anchor]))) anchor = i;
    if (anchor < 0) return null;

    const best = new Map<string, { score: number; verse: number; end: number; near: boolean }>();
    for (let k = this.from[known[anchor]]; k < this.from[known[anchor] + 1]; k++) {
      const pos = this.at[k];
      const v = this.verseOf(pos);
      const [lo, hi] = [this.starts[v], this.starts[v + 1]];
      let score = worth(count(known[anchor]));
      let matched = 1;
      // Forward from it to the blank: said right up to it, give or take a word.
      let p = pos;
      let missedAfter = 0;
      for (let i = anchor + 1; i < known.length; i++) {
        let q = p + 1;
        while (q < hi && q <= p + 2 && this.stream[q] !== known[i]) q++;
        if (q < hi && q <= p + 2 && this.stream[q] === known[i]) {
          score += worth(count(known[i]));
          matched++;
          p = q;
        } else missedAfter++;
      }
      if (missedAfter > 1 || p + 1 >= hi) continue;
      const end = p + 1;
      // Backward, a word or two missed or added on either side.
      p = pos;
      let gaps = 0;
      for (let i = anchor - 1; i >= 0 && gaps < 3; i--) {
        if (known[i] < 0) {
          gaps++;
          continue;
        }
        let q = p - 1;
        while (q >= lo && q >= p - 3 && this.stream[q] !== known[i]) q--;
        if (q >= lo && q >= p - 3 && this.stream[q] === known[i]) {
          score += worth(count(known[i]));
          matched++;
          p = q;
          gaps = 0;
        } else gaps++;
      }
      if (matched < 2) continue;
      score -= missedAfter * 0.15;
      const r = this.refs[v];
      const [book, chapter, verse] = [r >>> 16, (r >>> 8) & 0xff, r & 0xff];
      const here = near.some((x) => x.book === book && x.chapter === chapter && (x.verse === undefined || Math.abs(x.verse - verse) <= 2));
      if (here) score *= NEAR;
      if (score < (here && matched >= 3 ? NEED_NEAR : NEED) || (!here && matched < 3)) continue;
      // The same answer in another place is the same answer (Matthew and Luke).
      const key = Array.from(this.stream.slice(end, Math.min(hi, end + 2))).join(" ");
      const was = best.get(key);
      if (!was || score > was.score) best.set(key, { score, verse: v, end, near: here });
    }
    const [first, second] = [...best.values()].sort((a, b) => b.score - a.score);
    if (!first || (second && first.score < second.score * CLEAR && !(first.near && !second.near))) return null;
    const words = this.wordsFrom(first.verse, first.end - this.starts[first.verse]);
    if (!words) return null;
    const r = this.refs[first.verse];
    return { answer: words, book: r >>> 16, chapter: (r >>> 8) & 0xff, verse: r & 0xff, translation: this.bible.id, score: Math.round(first.score * 100) / 100 };
  }

  /** The verse's words from the `n`th to where the phrase ends (a comma, a stop), as printed. */
  private wordsFrom(v: number, n: number): string | null {
    const r = this.refs[v];
    const text = this.bible.books[r >>> 16]?.[((r >>> 8) & 0xff) - 1]?.[(r & 0xff) - 1] ?? "";
    const words = [...text.matchAll(WORD)];
    if (!words[n]) return null;
    // "Bear what?" isn't "…and come after me": the blank was in the words said, not after them.
    if (/^(?:and|but|or|nor|for)$/i.test(words[n][0])) return null;
    let end = n;
    while (end + 1 < words.length && end - n < 7 && !/[,;:.!?—()]/.test(text.slice(words[end].index! + words[end][0].length, words[end + 1].index!))) end++;
    return text.slice(words[n].index!, words[end].index! + words[end][0].length).replace(/\s+/g, " ").trim();
  }
}

/** What was said, without the words that lead into the blank rather than the verse ("…and he will do"). */
export const beforeBlank = (said: string): string => said.replace(LEAD_OUT, "").trim() || said;

/**
 * The answer to a blank in `line`, looked for in each translation loaded; the surest wins, the first
 * (the one on screen) when they're as sure. A few words before the blank ("Ask, and it shall be
 * what?") are read with the line before.
 */
export function answerBlank(finders: BlankFinder[], line: string, before: string, near: Place[]): (BlankAnswer & { asked: string }) | null {
  const b = blankIn(line);
  if (b === null) return null;
  const said = b.split(/\s+/).filter(Boolean).length < 7 ? `${before} ${b}`.trim() : b;
  let best: BlankAnswer | null = null;
  for (const f of finders) {
    const a = f.answer(said, near) ?? f.answer(beforeBlank(said), near);
    if (a && (!best || a.score > best.score * 1.1)) best = a;
  }
  if (!best) return null;
  const words = said.split(/\s+/);
  return { ...best, asked: `${words.length > 14 ? "…" : ""}${words.slice(-14).join(" ")} ____?` };
}
