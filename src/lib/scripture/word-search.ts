// Finding a verse from a few of its words, typed (Today's scriptures: "lord
// is my shepherd" finds Psalm 23:1). Every word typed must be in the verse
// (the last one may be unfinished); verses with the words together, in the
// order typed, come first. A plain scan: the whole Bible in a few
// milliseconds, so it runs as you type.

import type { Translation } from "./bible";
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
function addBook(t: Translation, b: number, into: Plain[]) {
  t.books[b]?.forEach((verses, c) => verses?.forEach((v, i) => v && into.push({ book: b, chapter: c + 1, verse: i + 1, plain: ` ${norm(v)} ` })));
}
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

/** Up to `limit` verses with every word typed (two words at least). */
export function findByWords(typed: string, bible: Translation, limit = 5): WordHit[] {
  const words = norm(typed).split(" ").filter(Boolean);
  if (words.length < 2 || words.join("").length < 6) return [];
  const last = words[words.length - 1];
  // Longest first: the rarest, so most verses are passed over at the first check.
  const whole = words.slice(0, -1).sort((a, b) => b.length - a.length);
  const phrase = ` ${words.join(" ")}`;
  const hits: { v: { book: number; chapter: number; verse: number; plain: string }; together: boolean }[] = [];
  for (const v of versesOf(bible)) {
    // The last word may still be being typed: its start is enough.
    if (last.length >= 4 && !v.plain.includes(` ${last}`)) continue;
    if (!whole.every((w) => v.plain.includes(` ${w} `))) continue;
    if (last.length < 4 && !v.plain.includes(` ${last}`)) continue;
    hits.push({ v, together: v.plain.includes(phrase) });
    if (hits.length > 400) break;
  }
  hits.sort((a, b) => Number(b.together) - Number(a.together) || a.v.plain.length - b.v.plain.length);
  return hits.slice(0, limit).map(({ v }) => ({ ref: { book: v.book, chapter: v.chapter, verseStart: v.verse, verseEnd: v.verse }, text: bible.books[v.book][v.chapter - 1][v.verse - 1] }));
}
