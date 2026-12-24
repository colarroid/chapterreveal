// Worship mode: from the words being sung, find the song and the slide.
//
// Every slide is indexed by its word triples ("great is thy", "is thy
// faithfulness"), and pairs for short lines. The last few words heard are
// scored against the index: rare phrases count for more than common ones
// ("i love you" is in hundreds of songs), and the song already being sung
// is preferred, so a chorus shared by two songs stays on the right one.
// Singing transcribes less cleanly than speech, so it never needs every
// word: two or three matching phrases are enough.
//
// Order counts too. Two songs can share a line, but rarely several lines in
// the same order, so phrases are strung into runs that move forward through
// a song (same slide, or on by one or two), and a song scores by its best
// run. The run's last phrase says where the singer is now.

import type { SongSlide } from "./songs";

export interface IndexedSong {
  id: string;
  title: string;
  slides: SongSlide[];
  /**
   * How the transcriber hears this song, learned from services where it was
   * on screen (lib/songs/sounds.ts): lines the lyrics don't explain, each
   * with the slide that was up. A Yoruba or Igbo song comes back from the
   * English transcriber as the same odd words every time, so those words
   * find the song where its real lyrics can't.
   */
  heard?: { slide: number; text: string }[];
}

/** A song that could be the one being sung, at the slide it's up to. */
export interface Candidate {
  song: number;
  slide: number;
  score: number;
  /**
   * How many different phrases of the song were heard, in order. A line
   * the song shares with others reaches a few, however often it's sung;
   * two of its lines, more.
   */
  reach: number;
}

export interface SongMatch extends Candidate {
  /** Safe to put on screen without the operator. */
  confident: boolean;
  /** The best few songs, best first (one each), for the operator to pick from. */
  candidates: Candidate[];
}

export interface MatchOptions {
  /** Only this song (a locked song): the question is which line, not which song. */
  only?: number;
  /**
   * A small nudge per song, about 1 to 1.35: songs sung widely across
   * churches, or recently here. Breaks near-ties; never decides on its own.
   */
  prior?: (song: number) => number;
}

/** How many of the latest words are compared: a couple of lines. */
const WINDOW = 20;

/**
 * When a song is clear enough to go up on its own: its score, and how far
 * ahead of the next song it must be. Tuned on a real songbook with
 * simulated mishearing (see the replay on the History page for services).
 */
export const CONFIDENT = { score: 2, lead: 1.5 };

export function words(text: string): string[] {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’`]/g, "")
    // Held notes: "ekeleeeee" and "ekele" are the same word.
    .replace(/(\p{L})\1{2,}/gu, "$1")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/**
 * A rough "sounds like" key, so a misheard word still counts: "breed" and
 * "breathe" both become "prt". Vowels after the first letter go, voiced
 * consonants become their unvoiced pair, and common spellings of one sound
 * are made the same.
 */
export function soundKey(word: string): string {
  const w = word
    .replace(/^kn|^wr/, (m) => m[1])
    .replace(/ph/g, "f")
    .replace(/gh/g, "")
    .replace(/ck/g, "k")
    .replace(/c(?=[eiy])/g, "s")
    .replace(/[cq]/g, "k")
    .replace(/x/g, "ks")
    .replace(/[td]h/g, "t")
    .replace(/wh/g, "w")
    .replace(/d/g, "t")
    .replace(/b/g, "p")
    .replace(/g/g, "k")
    .replace(/v/g, "f")
    .replace(/z/g, "s");
  const head = w[0] ?? "";
  const rest = w.slice(1).replace(/[aeiouyhw]/g, "");
  return (head + rest).replace(/(.)\1+/g, "$1");
}

type Posting = number; // song << 12 | slide

const pack = (song: number, slide: number): Posting => song * 4096 + slide;
const unpack = (p: Posting) => ({ song: Math.floor(p / 4096), slide: p % 4096 });

/** FNV-1a, 32-bit: a word as a number, so phrases can be numbers too. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
// Each distinct word is hashed once; a library repeats its words endlessly.
const wordHashes = new Map<string, number>();
function wordHash(w: string): number {
  let h = wordHashes.get(w);
  if (h === undefined) wordHashes.set(w, (h = hash(w)));
  return h;
}
/** Folds one more number into a running hash. */
function mix(h: number, x: number): number {
  h = Math.imul(h ^ x, 0x85ebca6b);
  h ^= h >>> 13;
  return Math.imul(h, 0xc2b2ae35) >>> 0;
}
// Phrases as numbers: three words in a row, two words (tagged apart), and
// three words by sound (tagged apart again).
const triple = (a: string, b: string, c: string) => mix(mix(mix(1, wordHash(a)), wordHash(b)), wordHash(c));
const pair = (a: string, b: string) => mix(mix(2, wordHash(a)), wordHash(b));
const soundTriple = (a: string, b: string, c: string) => mix(mix(mix(3, wordHash(a)), wordHash(b)), wordHash(c));

/**
 * The index packed into typed arrays: every phrase hash once, in order, with
 * where its postings start, and the postings themselves. A library of
 * thousands of songs holds over a million postings; as strings and arrays
 * that was hundreds of megabytes, which a media-desk PC can't spare.
 */
export interface PackedSongs {
  keys: Uint32Array;
  starts: Uint32Array;
  posts: Uint32Array;
  /** Slides whose words come again in their song (a chorus sung again): posting -> all of them. */
  twins: Map<Posting, number[]>;
  /** Each song's distinct phrases in order, one song after another, to tell when two songs are copies of each other. */
  phrases: Uint32Array;
  /** Where each song's phrases start, and the end of the last. */
  phraseStarts: Uint32Array;
}

/** What the index reads of a song. */
export type SongWords = Pick<IndexedSong, "slides" | "heard">;

/** Indexes songs in one go (off the page: lib/workers/build-index.worker.ts). */
export function packSongs(songs: SongWords[]): PackedSongs {
  const b = new Builder();
  for (const song of songs) b.add(song);
  return b.finish();
}

/** The index's memory, to hand over from the worker without copying it. */
export const packedBuffers = (p: PackedSongs) => [p.keys, p.starts, p.posts, p.phrases, p.phraseStarts].map((a) => a.buffer as ArrayBuffer);

/** Reads songs in one at a time, so a build can pause between songs and let the browser breathe. */
class Builder {
  private hashes: number[] = [];
  private posts: number[] = [];
  private count = 0;
  private twins = new Map<Posting, number[]>();
  private phrases: Uint32Array[] = [];
  // The same word sounds the same every time: work it out once.
  private sounds = new Map<string, string>();

  private sound(w: string): string {
    let k = this.sounds.get(w);
    if (k === undefined) this.sounds.set(w, (k = soundKey(w)));
    return k;
  }

  add(song: SongWords) {
    const si = this.count++;
    const slideWords = song.slides.slice(0, 4096).map((sl) => words(sl.text));
    const all = slideWords.flat();
    const set = new Set<number>();
    for (let i = 0; i + 2 < all.length; i++) set.add(triple(all[i], all[i + 1], all[i + 2]));
    this.phrases.push(Uint32Array.from(set).sort());
    const byText = new Map<string, number[]>();
    slideWords.forEach((w, i) => {
      const key = w.join(" ");
      const same = byText.get(key);
      if (same) same.push(i);
      else byText.set(key, [i]);
    });
    for (const same of byText.values()) if (same.length > 1) for (const i of same) this.twins.set(pack(si, i), same);
    let carry: string[] = [];
    slideWords.forEach((w, li) => {
      // The last words of the slide before join this one's first, so a
      // phrase sung across the change still points at the new slide.
      const seq = [...carry, ...w];
      const seen = new Set<number>();
      for (let i = 0; i + 2 < seq.length; i++) seen.add(triple(seq[i], seq[i + 1], seq[i + 2]));
      // Pairs too, marked apart, for slides of one or two short lines.
      for (let i = 0; i + 1 < w.length; i++) seen.add(pair(w[i], w[i + 1]));
      // And by sound, for words the transcriber heard slightly wrong.
      const k = seq.map((x) => this.sound(x));
      for (let i = 0; i + 2 < k.length; i++) seen.add(soundTriple(k[i], k[i + 1], k[i + 2]));
      const posting = pack(si, li);
      for (const g of seen) {
        this.hashes.push(g);
        this.posts.push(posting);
      }
      carry = w.slice(-2);
    });
    // Learned lines: their phrases point at their slide like lyrics do.
    // Triples only (pairs of odd words would be noise), each once per slide.
    const learned = new Map<number, Set<number>>();
    for (const h of song.heard ?? []) {
      if (h.slide < 0 || h.slide >= slideWords.length) continue;
      const w = words(h.text);
      let set = learned.get(h.slide);
      if (!set) learned.set(h.slide, (set = new Set()));
      for (let i = 0; i + 2 < w.length; i++) set.add(triple(w[i], w[i + 1], w[i + 2]));
    }
    for (const [slide, set] of learned) {
      const posting = pack(si, slide);
      for (const g of set) {
        this.hashes.push(g);
        this.posts.push(posting);
      }
    }
  }

  finish(): PackedSongs {
    // Group the postings by phrase: sort them by hash (two counting-sort
    // passes over the hash's halves, linear time), then read off each
    // distinct hash and where its postings start.
    const n = this.hashes.length;
    const hashes = Uint32Array.from(this.hashes);
    const posts = Uint32Array.from(this.posts);
    let order = new Uint32Array(n);
    for (let i = 0; i < n; i++) order[i] = i;
    for (const shift of [0, 16]) {
      const counts = new Uint32Array(65537);
      for (let i = 0; i < n; i++) counts[((hashes[order[i]] >>> shift) & 0xffff) + 1]++;
      for (let d = 1; d <= 65536; d++) counts[d] += counts[d - 1];
      const next = new Uint32Array(n);
      for (let i = 0; i < n; i++) next[counts[(hashes[order[i]] >>> shift) & 0xffff]++] = order[i];
      order = next;
    }
    const sortedPosts = new Uint32Array(n);
    const keys: number[] = [];
    const starts: number[] = [];
    let last = -1;
    for (let i = 0; i < n; i++) {
      const h = hashes[order[i]];
      sortedPosts[i] = posts[order[i]];
      if (h !== last) {
        keys.push(h);
        starts.push(i);
        last = h;
      }
    }
    starts.push(n);
    const phraseStarts = new Uint32Array(this.phrases.length + 1);
    this.phrases.forEach((p, i) => (phraseStarts[i + 1] = phraseStarts[i] + p.length));
    const phrases = new Uint32Array(phraseStarts[this.phrases.length]);
    this.phrases.forEach((p, i) => phrases.set(p, phraseStarts[i]));
    return { keys: Uint32Array.from(keys), starts: Uint32Array.from(starts), posts: sortedPosts, twins: this.twins, phrases, phraseStarts };
  }
}

export class SongIndex {
  readonly songs: IndexedSong[];
  private keys: Uint32Array;
  private starts: Uint32Array;
  private posts: Uint32Array;
  private twins: Map<Posting, number[]>;
  private phrases: Uint32Array;
  private phraseStarts: Uint32Array;

  /** Indexes the songs now, in one go (fine for a playlist or a test; thousands of songs take a couple of seconds: see build). */
  constructor(songs: IndexedSong[], packed?: PackedSongs) {
    this.songs = songs;
    packed ??= packSongs(songs);
    this.keys = packed.keys;
    this.starts = packed.starts;
    this.posts = packed.posts;
    this.twins = packed.twins;
    this.phrases = packed.phrases;
    this.phraseStarts = packed.phraseStarts;
  }

  /**
   * Indexes a whole library on the page without freezing it (where there's no
   * other thread to do it: lib/workers/away.ts): it pauses every so many
   * songs to let the browser draw and answer clicks.
   */
  static async build(songs: IndexedSong[], yieldEvery = 100): Promise<SongIndex> {
    const b = new Builder();
    for (let i = 0; i < songs.length; i++) {
      b.add(songs[i]);
      if ((i + 1) % yieldEvery === 0) await new Promise((r) => setTimeout(r, 0));
    }
    return new SongIndex(songs, b.finish());
  }

  /** Where a phrase's postings are: [from, to) in posts; empty when it's in no song. */
  private range(h: number): [number, number] {
    let lo = 0;
    let hi = this.keys.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this.keys[mid] < h) lo = mid + 1;
      else hi = mid;
    }
    return lo < this.keys.length && this.keys[lo] === h ? [this.starts[lo], this.starts[lo + 1]] : [0, 0];
  }

  /**
   * The slide that best matches what was just sung. `heard` is the recent
   * transcript (the last couple of lines are used); `current` is what is on
   * screen now, if anything, and `next` the slide that follows it in the
   * order the church sings the song.
   */
  match(heard: string, current?: { song: number; slide: number; next?: number } | null, opts: MatchOptions = {}): SongMatch | null {
    const w = words(heard).slice(-WINDOW);
    if (w.length < 3) return null;

    // Every phrase heard that's in a song: where in the words it was heard,
    // which slide it's on, and how much it says (rare phrases say more).
    const hits = new Map<number, Hit[]>();
    // `phrase`: the three words by sound, so the same phrase heard as
    // words and as sounds, or sung twice, counts once towards reach.
    const add = (g: number, weight: number, at: number, phrase?: number) => {
      const [from, to] = this.range(g);
      if (from === to) return;
      const idf = weight / Math.log2(2 + (to - from));
      for (let i = from; i < to; i++) {
        const { song, slide } = unpack(this.posts[i]);
        if (opts.only !== undefined && song !== opts.only) continue;
        let h = hits.get(song);
        if (!h) hits.set(song, (h = []));
        h.push({ at, slide, weight: idf, phrase });
      }
    };
    const k = w.map(soundKey);
    const phraseAt = (i: number) => soundTriple(k[i], k[i + 1], k[i + 2]);
    for (let i = 0; i + 2 < w.length; i++) add(triple(w[i], w[i + 1], w[i + 2]), 1, i + 2, phraseAt(i));
    for (let i = 0; i + 1 < w.length; i++) add(pair(w[i], w[i + 1]), 0.35, i + 1);
    for (let i = 0; i + 2 < k.length; i++) add(phraseAt(i), 0.6, i + 2, phraseAt(i));
    if (!hits.size) return null;

    const scored: Candidate[] = [];
    let inCurrent: Candidate | null = null;
    for (const [song, list] of hits) {
      // The song on screen: a line two of its slides share is the one that's up.
      const run = bestRun(list, current?.song === song ? current.slide : undefined);
      let s = run.score;
      let slide = run.slide;
      // Prefer the song being sung, and within it the slides just ahead.
      if (current && song === current.song) {
        slide = this.nearest(song, slide, current.slide);
        s *= 1.5;
        const ahead = slide - current.slide;
        if (ahead === 0 || (current.next === undefined ? ahead === 1 : slide === current.next)) s *= 1.25;
        // A weaker match is enough to move within the song on screen.
        if (slide >= current.slide - 1 && slide <= current.slide + 3) inCurrent = { song, slide, score: s, reach: run.reach };
      }
      s *= Math.min(1.35, Math.max(1, opts.prior?.(song) ?? 1));
      scored.push({ song, slide, score: s, reach: run.reach });
    }
    scored.sort((a, b) => b.score - a.score);
    const round = (c: Candidate): Candidate => ({ ...c, score: Math.round(c.score * 100) / 100 });
    // Libraries often hold the same song twice (a new title, a line split
    // differently). Copies count as one: offered once, and not as a rival
    // that keeps the song from ever being clear.
    // A song and a medley it's pasted into are the same words too: not
    // rivals either. Whichever is on screen leads (it's boosted above), so a
    // medley on screen is followed through its songs in any order.
    const distinct: Candidate[] = [];
    for (const c of scored) {
      if (!distinct.some((d) => this.copies(d.song, c.song) || this.within(d.song, c.song))) distinct.push(c);
      if (distinct.length === 3) break;
    }
    const candidates = distinct.slice(0, 3).map(round);
    const best = scored[0];
    const runnerUp = distinct[1]?.score ?? 0;

    // Confident: enough matching phrases, and clearly ahead of any other
    // song. With one song to choose from (locked), only the line is in
    // question, so less is needed.
    const locked = opts.only !== undefined;
    const confident = locked ? best.score >= 0.6 : best.score >= CONFIDENT.score && best.score >= runnerUp * CONFIDENT.lead;
    if (confident) return { ...round(best), confident, candidates };
    if (inCurrent && inCurrent.score >= 0.6 && inCurrent.score >= best.score * 0.8) {
      return { ...round(inCurrent), confident: true, candidates };
    }
    return { ...round(best), confident: false, candidates };
  }

  /**
   * Whether two songs are copies: most of the smaller one's phrases (three
   * words in a row) are in the other. Phrases, not words: worship songs
   * share most of their words ("Lord", "holy", "worthy"), and two different
   * songs with the same chorus must stay rivals, or one goes up as if sure.
   */
  /**
   * Whether one song is (nearly all) inside the other: a song and a medley
   * or praise sheet it's pasted into. Unlike copies, sizes can differ.
   */
  private within(a: number, b: number): boolean {
    if (a === b) return true;
    const { small, both } = this.shared(a, b);
    // A line or two in common is a shared chorus, not a song inside another.
    return small >= 6 && both / small >= 0.8;
  }

  private copies(a: number, b: number): boolean {
    if (a === b) return true;
    const { small, big, both } = this.shared(a, b);
    // Very different sizes: one is a medley or a fragment, not a copy.
    return small > 0 && small >= big * 0.5 && both / small >= 0.7;
  }

  /** How many different phrases two songs have, and how many of them in both (each song's are in order). */
  private shared(a: number, b: number) {
    let i = this.phraseStarts[a];
    let j = this.phraseStarts[b];
    const iEnd = this.phraseStarts[a + 1];
    const jEnd = this.phraseStarts[b + 1];
    const [x, y] = [iEnd - i, jEnd - j];
    let both = 0;
    while (i < iEnd && j < jEnd) {
      const d = this.phrases[i] - this.phrases[j];
      if (d === 0) both++;
      if (d <= 0) i++;
      if (d >= 0) j++;
    }
    return { small: Math.min(x, y), big: Math.max(x, y), both };
  }

  /** Of a slide and its twins (the same words again), the one nearest ahead of `from`. */
  private nearest(song: number, slide: number, from: number): number {
    const twins = this.twins.get(pack(song, slide));
    if (!twins) return slide;
    return twins.find((t) => t >= from) ?? twins[twins.length - 1];
  }

  /**
   * Whether the words just heard are the last line of this slide, so the
   * next slide can go up a moment early and people read ahead of the singer.
   * Only for slides of two lines or more, and only when the ending isn't
   * also sung earlier in the slide.
   */
  atLastLine(song: number, slide: number, heard: string): boolean {
    const lines = (this.songs[song]?.slides[slide]?.text ?? "")
      .split("\n")
      .map(words)
      .filter((l) => l.length);
    if (lines.length < 2) return false;
    const tail = words(heard).slice(-3);
    if (tail.length < 3) return false;
    const has = (line: string[], key: (x: string) => string) => {
      const t = tail.map(key).join(" ");
      for (let i = 0; i + 2 < line.length; i++) if (line.slice(i, i + 3).map(key).join(" ") === t) return true;
      return false;
    };
    const last = lines[lines.length - 1];
    const earlier = lines.slice(0, -1).flat();
    const same = (x: string) => x;
    if (has(last, same)) return !has(earlier, same);
    return has(last, soundKey) && !has(earlier, soundKey);
  }
}

type Hit = { at: number; slide: number; weight: number; phrase?: number };

/**
 * The best run of phrases through one song: heard in order, each on the
 * same slide as the one before or a slide or two further on. Returns its
 * score and the slide it ends on (where the singer is now).
 *
 * `up`: the slide on screen, for the song that's up. Slides often end
 * alike ("Everything to God in prayer" closes two in What a Friend): words
 * on both count once, and what fits both is the slide that's up, else the
 * earlier. (The later one won, two slides on, and following stopped there.)
 */
function bestRun(list: Hit[], up?: number): { score: number; slide: number; reach: number } {
  const hits = [...list].sort((a, b) => a.at - b.at);
  const best = new Array<number>(hits.length);
  const prev = new Array<number>(hits.length).fill(-1);
  let top = { score: 0, slide: 0, at: -1, end: -1 };
  for (let i = 0; i < hits.length; i++) {
    let before = 0;
    for (let j = 0; j < i; j++) {
      const step = hits[i].slide - hits[j].slide;
      if (up !== undefined && step > 0 && hits[j].at === hits[i].at) continue;
      if (step >= 0 && step <= 2 && best[j] > before) {
        before = best[j];
        prev[i] = j;
      }
    }
    best[i] = hits[i].weight + before;
    // The highest run wins; between equal runs, the one heard last.
    const level = Math.abs(best[i] - top.score) < 1e-9;
    const keep = up !== undefined && level && hits[i].at === top.at && (top.slide === up || (hits[i].slide !== up && hits[i].slide > top.slide));
    if (best[i] > top.score + 1e-9 || (level && hits[i].at >= top.at && !keep)) {
      top = { score: best[i], slide: hits[i].slide, at: hits[i].at, end: i };
    }
  }
  // How much of the song the run heard: its distinct phrases. A line sung
  // five times is still one line.
  const phrases = new Set<number>();
  for (let i = top.end; i >= 0; i = prev[i]) {
    const ph = hits[i].phrase;
    if (ph !== undefined) phrases.add(ph);
  }
  return { score: top.score, slide: top.slide, reach: phrases.size };
}
