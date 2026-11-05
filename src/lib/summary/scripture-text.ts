// The words of the verses shown in a service, kept with its sermon summary.

/** Book, then chapter, then verse: how a translation's file holds its text. */
export type BibleBooks = string[][][];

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
