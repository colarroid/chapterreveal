"use client";

// Verses put in the preacher's own words, found in this browser: a small
// open model (bge-small-en-v1.5) turns the line into numbers and the nearest
// of every verse's numbers (worked out ahead, public/verse-match) is the
// verse it sounds like. No internet once its files are kept (about 60 MB,
// fetched with the consoles, lib/offline-kit.ts), an answer in well under a tenth of a second, in a worker so
// the console and the projector never wait on it.
//
// It is right most of the time on lines that sound like scripture (the cue
// in lib/live/paraphrase-cue.ts), not on everything a sermon says, so its
// answers are cards for the operator, never put up by themselves.

export interface VerseHit {
  /** Book, from 0, as VerseRef. */
  book: number;
  chapter: number;
  verse: number;
  /** -1 to 1; real paraphrases scored 0.75 to 0.93 over past services. */
  score: number;
}

/**
 * From this close, the nearest verse is offered as a card. Over past
 * services (2026-11), lines with a scripture cue that were a verse in the
 * preacher's words scored 0.75-0.93 and 9 of 10 cleared this; lines with a
 * cue that weren't a verse scored 0.62-0.79 and 2 of 18 did.
 */
export const CARD_SCORE = 0.77;

type Reply =
  | { type: "ready" }
  | { type: "failed"; error: string }
  | { type: "match"; id: number; hits: VerseHit[] | null }
  | { type: "embedded"; id: number; vectors: Float32Array[] | null };

let worker: Worker | null = null;
let ready = false;
let nextId = 1;
const waiting = new Map<number, (hits: VerseHit[] | null) => void>();
const embedding = new Map<number, (vectors: Float32Array[] | null) => void>();

/** Starts loading the model and the verses (the first time from the internet, then from this browser). */
export function startVerseMatch() {
  if (worker || typeof Worker === "undefined") return;
  try {
    worker = new Worker("/verse-match/worker.mjs", { type: "module" });
  } catch {
    return;
  }
  worker.onmessage = (e: MessageEvent<Reply>) => {
    const msg = e.data;
    if (msg.type === "ready") ready = true;
    else if (msg.type === "failed") {
      // Offline before it was ever kept, or blocked: tried again next time listening starts.
      worker?.terminate();
      worker = null;
      for (const done of waiting.values()) done(null);
      waiting.clear();
      for (const done of embedding.values()) done(null);
      embedding.clear();
    } else if (msg.type === "match") {
      waiting.get(msg.id)?.(msg.hits);
      waiting.delete(msg.id);
    } else if (msg.type === "embedded") {
      embedding.get(msg.id)?.(msg.vectors);
      embedding.delete(msg.id);
    }
  };
  worker.postMessage({ type: "load" });
}

/** The verses `text` sounds like, nearest first; null while it is still loading or couldn't. */
export function matchVerse(text: string, k = 3): Promise<VerseHit[] | null> {
  if (!worker || !ready) return Promise.resolve(null);
  const id = nextId++;
  return new Promise((resolve) => {
    waiting.set(id, resolve);
    worker!.postMessage({ type: "match", id, text, k });
  });
}

/**
 * The verses of a book, or of one chapter of it, that `lines` describe: each
 * verse scored by its closest line (KJV and BSB wording, as the index has
 * them), best first; null while it is still loading or couldn't.
 */
export function matchWithin(lines: string[], scope: { book: number; chapter?: number }, k = 5): Promise<VerseHit[] | null> {
  if (!worker || !ready || !lines.length) return Promise.resolve(null);
  const id = nextId++;
  return new Promise((resolve) => {
    waiting.set(id, resolve);
    worker!.postMessage({ type: "within", id, lines, scope, k });
  });
}

/**
 * Texts as the model's numbers (length 1, so two compare by their dot
 * product: 1 the same, near 0 unrelated); null while it is still loading or
 * couldn't. The same model as for verses, so it's loaded once.
 */
export function embedTexts(texts: string[]): Promise<Float32Array[] | null> {
  if (!worker || !ready || !texts.length) return Promise.resolve(texts.length ? null : []);
  const id = nextId++;
  return new Promise((resolve) => {
    embedding.set(id, resolve);
    worker!.postMessage({ type: "embed", id, texts });
  });
}

/** The verse worth a card, if the nearest is close enough. */
export function looseQuote(hits: VerseHit[] | null): VerseHit | null {
  const top = hits?.[0];
  return top && top.score >= CARD_SCORE ? top : null;
}

/** Without words that say it's scripture ("the Bible says…"), the nearest verse must be this close for a card. */
export const CARD_SCORE_NO_CUE = 0.86;
/** A verse of a passage in view (up, named, or shown lately) counts this much nearer; one of its book, this much. */
export const IN_VIEW_BOOST = 0.03;
/**
 * With the words checked as well (lib/scripture/word-overlap.ts): each
 * verse's closeness plus this much of the share of the words said that are
 * in it. "David grew stronger and stronger" is then 2 Samuel 3:1, not four
 * verses that only sounded like it. On 95 hand-labelled lines of eight
 * sermons (2026-11-30) the right verse came first for 40 of 60 against 30,
 * at these thresholds, raised so that no more lines that weren't
 * scripture got a card (10 of 35, and none of 800 ordinary lines). Then
 * checked blind on 22 sermons it wasn't tuned on (532 lines either way
 * offered a card, each labelled without knowing which): the right verse
 * first for 403 of 466 lines of scripture against 305, a card on 61 of the
 * 66 that weren't against 36 (worship, mostly: "Magnify the name of the
 * Lord"), and 19 read without a cue now missed (0.93 without a cue).
 */
export const WORD_WEIGHT = 0.1;
export const WORDS_CARD_SCORE = 0.78;
export const WORDS_CARD_SCORE_NO_CUE = 0.93;
/** Candidates the meaning model gives for the words to be checked against. */
export const PARAPHRASE_CANDIDATES = 20;
export const SAME_BOOK_BOOST = 0.01;
/** Other verses as near as the nearest (after the boost), offered with it, up to CARDS_MOST. */
export const CARDS_NEAR = 0.03;
export const CARDS_MOST = 3;

/**
 * The verses to offer as cards for a line in the preacher's own words, best
 * first. Hand-labelling every candidate in eight sermons (2026-11-29): with
 * a scripture cue, 78% were scripture but the whole Bible's nearest verse was
 * the right one only 44% of the time; several of the wrong ones were in the
 * chapter being preached ("launch into the deep" in a sermon on Luke 5 is
 * Luke 5:4, not Matthew 15:15). So verses of the passages in view rank
 * higher, and up to three as near as each other are offered. Without a cue
 * only 0.86 and up (two in three right; below, mostly worship words that
 * sound like a psalm).
 */
export function paraphraseCards(hits: VerseHit[] | null, cue: boolean, inView: { book: number; chapter: number }[] = [], words?: (h: VerseHit) => number): VerseHit[] {
  if (!hits?.length) return [];
  const min = words ? (cue ? WORDS_CARD_SCORE : WORDS_CARD_SCORE_NO_CUE) : cue ? CARD_SCORE : CARD_SCORE_NO_CUE;
  const ranked = hits
    .map((h) => ({ h, near: h.score + (words ? WORD_WEIGHT * words(h) : 0), here: inView.some((p) => p.book === h.book && p.chapter === h.chapter) }))
    .filter((x) => x.near >= min - (x.here ? IN_VIEW_BOOST : 0))
    .map((x) => ({ h: x.h, s: x.near + (x.here ? IN_VIEW_BOOST : inView.some((p) => p.book === x.h.book) ? SAME_BOOK_BOOST : 0) }))
    .sort((a, b) => b.s - a.s);
  if (!ranked.length) return [];
  return ranked.filter((x) => ranked[0].s - x.s <= CARDS_NEAR).slice(0, CARDS_MOST).map((x) => x.h);
}

