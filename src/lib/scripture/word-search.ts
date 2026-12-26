// Finding a verse from a few of its words, typed (Today's scriptures: "lord
// is my shepherd" finds Psalm 23:1). Every word typed must be in the verse
// (the last one may be unfinished); verses with the words together, in the
// order typed, come first. A plain scan: the whole Bible in a few
// milliseconds, so it runs with each letter typed. When no verse has them
// all, the closest: said from memory, a word is often not the Bible's
// ("flesh and blood shall not inherit": 1 Corinthians 15:50 has "cannot").

import type { Translation } from "./bible";
import { BOOKS } from "./books";
import type { VerseRef } from "./parser";

export interface WordHit {
  ref: VerseRef;
  text: string;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

type Plain = { book: number; chapter: number; verse: number; plain: string };
// Each translation's verses, normalised once.
const cache = new WeakMap<Translation, Plain[]>();
/** The verses with each of the last words looked for: a phrase typed keeps its finished words, and only the last one changes. */
const withWord = new WeakMap<Plain[], Map<string, Plain[]>>();
const WORDS_KEPT = 24;
function versesWith(word: string, all: Plain[]): Plain[] {
  let kept = withWord.get(all);
  if (!kept) withWord.set(all, (kept = new Map()));
  let found = kept.get(word);
  if (!found) {
    found = all.filter((v) => v.plain.includes(` ${word} `));
    if (kept.size >= WORDS_KEPT) kept.delete(kept.keys().next().value!);
    kept.set(word, found);
  }
  return found;
}
const plainOf = (v: string) => ` ${norm(v)} `;
function addBook(t: Translation, b: number, into: Plain[], plain: (v: string) => string = plainOf) {
  t.books[b]?.forEach((verses, c) => verses?.forEach((v, i) => v && into.push({ book: b, chapter: c + 1, verse: i + 1, plain: plain(v) })));
}
/** Whether a translation can already be searched by its words. */
export const wordsReady = (t: Translation) => cache.has(t);
/** Keeps a translation's verses as normalised on another thread (plainVerses, one a line). False when they aren't all there. */
export function keepPlain(t: Translation, lines: string): boolean {
  const plain = lines.split("\n");
  const all: Plain[] = [];
  let n = 0;
  for (let b = 0; b < t.books.length; b++) addBook(t, b, all, () => plain[n++]);
  if (n !== plain.length) return false;
  cache.set(t, all);
  return true;
}
/** Every verse there is, normalised, in order (worked out off the page: lib/workers/build-index.worker.ts). */
export const plainVerses = (books: Translation["books"]): string[] => books.flatMap((chapters) => (chapters ?? []).flatMap((verses) => (verses ?? []).filter(Boolean).map(plainOf)));
function versesOf(t: Translation) {
  let all = cache.get(t);
  if (all) return all;
  all = [];
  for (let b = 0; b < t.books.length; b++) addBook(t, b, all);
  cache.set(t, all);
  return all;
}

/**
 * Gets a translation ready for findByWords in the background, a few books
 * at a time, so the first search doesn't freeze the console (all at once it
 * was about 90 ms).
 */
export async function warmWords(t: Translation): Promise<void> {
  if (cache.has(t)) return;
  const all: Plain[] = [];
  let since = 0;
  for (let b = 0; b < t.books.length; b++) {
    const before = all.length;
    addBook(t, b, all);
    since += all.length - before;
    // A pause every thousand verses or so: each piece a few milliseconds.
    if (since >= 1000) {
      since = 0;
      await new Promise((r) => setTimeout(r, 0));
      if (cache.has(t)) return;
    }
  }
  cache.set(t, all);
}

/** Where a search looks: one book, or one chapter of it. */
export interface WordScope {
  book: number;
  chapter?: number;
}

const ORDINALS: Record<string, number> = { "1": 1, "2": 2, "3": 3, i: 1, ii: 2, iii: 3, first: 1, second: 2, third: 3, "1st": 1, "2nd": 2, "3rd": 3 };
/** Each book's names as typed or said ("john", "jn", "song of songs"), without its number. */
const NAMES = BOOKS.map((b) => new Set([b.ordinal ? b.name.slice(2) : b.name, b.ordinal ? b.short.slice(2) : b.short, ...b.spoken, ...b.abbr].map(norm)));
// Words that only lead into the phrase ("where it says", "that talks about").
const LEAD_IN = /^(?:(?:where|that|which|the one|verse|scripture)\s+)?(?:it\s+)?(?:says?|said|talks? about|mentions?)\s+/;

/**
 * A book (and chapter) named before the words: "John 3 so loved the world",
 * "in Romans chapter 8 where it says all things", "1 cor love is patient".
 * The book's name must be whole (a standard short form counts); the words
 * are what's left. Null when it doesn't start with a book.
 */
export function scopeOf(typed: string, bible: Translation): { scope: WordScope; words: string } | null {
  const t = norm(typed).replace(/^in /, "").split(" ");
  const ordinal = ORDINALS[t[0]];
  const from = ordinal ? 1 : 0;
  // The longest name first ("song of songs" before "song").
  for (let n = Math.min(3, t.length - from); n >= 1; n--) {
    const name = t.slice(from, from + n).join(" ");
    const book = BOOKS.findIndex((b, i) => (b.ordinal ?? 0) === (ordinal ?? 0) && NAMES[i].has(name) && (bible.books[i]?.length ?? 0) > 0);
    if (book === -1) continue;
    let rest = t.slice(from + n);
    if (rest[0] === "chapter" || rest[0] === "ch") rest = rest.slice(1);
    let chapter: number | undefined;
    if (/^\d+$/.test(rest[0] ?? "")) {
      chapter = Number(rest[0]);
      rest = rest.slice(1);
      // A chapter it doesn't have: no search, rather than the whole book.
      if (!bible.books[book][chapter - 1]) return null;
    }
    const words = rest.join(" ").replace(LEAD_IN, "");
    return { scope: { book, ...(chapter && { chapter }) }, words };
  }
  return null;
}

/** A search with or without a book (and chapter) first: "John 3 so loved" looks in John 3 only. */
export function findTyped(typed: string, bible: Translation, limit = 5): WordHit[] {
  const scoped = scopeOf(typed, bible);
  if (scoped) {
    const hits = findByWords(scoped.words, bible, limit, scoped.scope);
    if (hits.length) return hits;
  }
  const hits = findByWords(typed, bible, limit);
  return hits.length ? hits : findClosest(typed, bible, limit);
}

/** Words that carry little: a verse may have others in their place ("shall not" for "cannot"). */
const SMALL = new Set(
  "the a an and or but of to in on at by for from with into unto upon is are was were be been am do does did has have had hath shall shalt will wilt would should may might can cannot not no nor it its he she they we you ye i him her them us me my your our his their thy thee thou this that these those who which what as so then there when".split(" "),
);

/**
 * The verses closest to a phrase no verse has whole: every word that matters
 * in it (three at least), or all but one of four or more. Those sharing the
 * longest run of the phrase first. The last word may be unfinished.
 */
function findClosest(typed: string, bible: Translation, limit: number): WordHit[] {
  const words = norm(typed).replace(LEAD_IN, "").split(" ").filter(Boolean);
  const matter = [...new Set(words.filter((w) => !SMALL.has(w)))];
  if (matter.length < 3) return [];
  const last = words[words.length - 1];
  const has = (plain: string, w: string) => plain.includes(w === last ? ` ${w}` : ` ${w} `);
  const mayMiss = matter.length >= 4 ? 1 : 0;
  // The longest run of the phrase, word by word, found in the verse.
  const run = (plain: string) => {
    let best = 0;
    for (let i = 0; i < words.length; i++) {
      let n = best + 1;
      while (i + n <= words.length && plain.includes(` ${words.slice(i, i + n).join(" ")}${i + n === words.length ? "" : " "}`)) best = n++;
    }
    return best;
  };
  const hits: { v: Plain; missed: number; run: number }[] = [];
  for (const v of versesOf(bible)) {
    let missed = 0;
    for (const w of matter) if (!has(v.plain, w) && ++missed > mayMiss) break;
    if (missed <= mayMiss) hits.push({ v, missed, run: run(v.plain) });
  }
  hits.sort((a, b) => b.run - b.missed - (a.run - a.missed) || a.v.plain.length - b.v.plain.length);
  return hits.slice(0, limit).map(({ v }) => ({ ref: { book: v.book, chapter: v.chapter, verseStart: v.verse, verseEnd: v.verse }, text: bible.books[v.book][v.chapter - 1][v.verse - 1] }));
}

/**
 * Up to `limit` verses with every word typed (two words at least), in the
 * whole Bible or (`scope`) one book or chapter, where one word is enough.
 */
export function findByWords(typed: string, bible: Translation, limit = 5, scope?: WordScope): WordHit[] {
  const words = norm(typed).replace(LEAD_IN, "").split(" ").filter(Boolean);
  if (scope ? !words.length || words.join("").length < 3 : words.length < 2 || words.join("").length < 6) return [];
  const last = words[words.length - 1];
  // Longest first: the rarest, so most verses are passed over at the first check.
  const whole = words.slice(0, -1).sort((a, b) => b.length - a.length);
  const phrase = ` ${words.join(" ")}`;
  const hits: { v: { book: number; chapter: number; verse: number; plain: string }; together: boolean }[] = [];
  // Looked for among the verses with the longest finished word.
  for (const v of whole[0] ? versesWith(whole[0], versesOf(bible)) : versesOf(bible)) {
    if (scope && (v.book !== scope.book || (scope.chapter && v.chapter !== scope.chapter))) continue;
    // The last word may still be being typed: its start is enough.
    if (!v.plain.includes(` ${last}`)) continue;
    if (!whole.every((w) => v.plain.includes(` ${w} `))) continue;
    hits.push({ v, together: v.plain.includes(phrase) });
    if (hits.length > 400) break;
  }
  // In a chapter, the verses in order: the preacher is reading through it.
  hits.sort((a, b) => Number(b.together) - Number(a.together) || (scope ? 0 : a.v.plain.length - b.v.plain.length));
  return hits.slice(0, limit).map(({ v }) => ({ ref: { book: v.book, chapter: v.chapter, verseStart: v.verse, verseEnd: v.verse }, text: bible.books[v.book][v.chapter - 1][v.verse - 1] }));
}
