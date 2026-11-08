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

/** A verse auto mode put up and replaced with another this soon was misheard, not preached. */
export const FLASH_MS = 10_000;

/**
 * The verses shown, without the ones that only flashed up: put there by auto
 * mode and replaced with a different verse within seconds, never shown for
 * longer. A real service (Hope Nation, 2026-11-08) showed Philippians 4:18
 * for seven seconds between two showings of 4:7, and it reached the summary.
 */
export function withoutFlashes<T extends ShownVerse & { shown_at: string; source: string | null }>(shown: T[]): T[] {
  const time = (v: T) => new Date(v.shown_at).getTime();
  const flash = (v: T, i: number) => {
    const next = shown[i + 1];
    return v.source === "detected" && !!next && next.label !== v.label && time(next) - time(v) < FLASH_MS;
  };
  const stayed = new Set(shown.filter((v, i) => !flash(v, i)).map((v) => v.label));
  return shown.filter((v) => stayed.has(v.label));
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
