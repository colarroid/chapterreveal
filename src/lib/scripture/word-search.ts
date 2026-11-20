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

// Each translation's verses, normalised once.
const cache = new WeakMap<Translation, { book: number; chapter: number; verse: number; plain: string }[]>();
function versesOf(t: Translation) {
  let all = cache.get(t);
  if (all) return all;
  all = [];
  t.books.forEach((chapters, b) => chapters?.forEach((verses, c) => verses?.forEach((v, i) => v && all!.push({ book: b, chapter: c + 1, verse: i + 1, plain: ` ${norm(v)} ` }))));
  cache.set(t, all);
  return all;
}

/** Up to `limit` verses with every word typed (two words at least). */
export function findByWords(typed: string, bible: Translation, limit = 5): WordHit[] {
  const words = norm(typed).split(" ").filter(Boolean);
  if (words.length < 2 || words.join("").length < 6) return [];
  const last = words[words.length - 1];
  const whole = words.slice(0, -1);
  const phrase = ` ${words.join(" ")}`;
  const hits: { v: { book: number; chapter: number; verse: number; plain: string }; together: boolean }[] = [];
  for (const v of versesOf(bible)) {
    if (!whole.every((w) => v.plain.includes(` ${w} `))) continue;
    // The last word may still be being typed: its start is enough.
    if (!v.plain.includes(` ${last}`)) continue;
    hits.push({ v, together: v.plain.includes(phrase) });
    if (hits.length > 400) break;
  }
  hits.sort((a, b) => Number(b.together) - Number(a.together) || a.v.plain.length - b.v.plain.length);
  return hits.slice(0, limit).map(({ v }) => ({ ref: { book: v.book, chapter: v.chapter, verseStart: v.verse, verseEnd: v.verse }, text: bible.books[v.book][v.chapter - 1][v.verse - 1] }));
}
