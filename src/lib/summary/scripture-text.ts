// The words of the verses shown in a service, kept with its sermon summary.

/** Book, then chapter, then verse: how a translation's file holds its text. */
export type BibleBooks = string[][][];

export interface ShownVerse {
  label: string;
  translation: string;
  book: number;
  chapter: number;
  verse_start: number | null;
  verse_end: number | null;
}

/**
 * The verses shown in a service, each once, in order, for its summary. A long
 * verse goes up in slides ("Job 1:5 (1/2)"), and a verse is often shown before
 * the range it's part of: only the verse, and only the widest range, are kept.
 */
export function uniqueVerses<T extends ShownVerse>(shown: T[]): T[] {
  const end = (v: ShownVerse) => v.verse_end ?? v.verse_start ?? 0;
  const inside = (a: ShownVerse, b: ShownVerse) =>
    a !== b && a.book === b.book && a.chapter === b.chapter && a.verse_start !== null && b.verse_start !== null && b.verse_start <= a.verse_start && end(a) <= end(b);
  const cleaned = shown.map((v) => ({ ...v, label: v.label.replace(/\s*\(\d+\/\d+\)$/, "") }));
  const seen = new Set<string>();
  const once = cleaned.filter((v) => !seen.has(v.label) && !!seen.add(v.label));
  return once.filter((v) => !once.some((other) => inside(v, other)));
}

/** Most verses kept for one reference. */
const MOST_VERSES = 30;

/**
 * A reference's words, or null when there's nothing to keep: a whole chapter
 * (no verse named), or a verse this translation doesn't have.
 */
export function verseText(books: BibleBooks, r: { book: number; chapter: number; verse_start: number | null; verse_end: number | null }): string | null {
  if (r.verse_start === null) return null;
  const chapter = books[r.book]?.[r.chapter - 1];
  if (!chapter) return null;
  const end = Math.min(r.verse_end ?? r.verse_start, r.verse_start + MOST_VERSES - 1);
  const words = chapter.slice(r.verse_start - 1, end).filter(Boolean);
  return words.length ? words.join(" ") : null;
}
