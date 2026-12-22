// Type-ahead for the verse search box, as in the quick search of VideoPsalm
// or EasyWorship: "ps" then Space becomes "Psalm ", waiting for the chapter;
// "23" then Space becomes "Psalm 23:", waiting for the verse; after the verse,
// Space starts a range ("Psalm 23:1-"). So the operator never types a full
// book name or a colon, and the box always shows a clean reference.
//
// Short forms several books share ("jo": John, Job, Joel, Jonah, 1 John) go to
// the book most often preached from; the suggestions under the box list the
// others. A standard abbreviation typed in full always wins ("jb" is Job).

import { BOOKS } from "./books";
import type { BibleShape, VerseRef } from "./parser";

/** Most preached from first, roughly; the rest follow in Bible order. */
const POPULAR = [
  "Psalms", "John", "Matthew", "Romans", "Genesis", "Proverbs", "Isaiah", "Luke", "Acts", "Mark",
  "Hebrews", "1 Corinthians", "Ephesians", "Philippians", "James", "Galatians", "Revelation", "Exodus",
  "Jeremiah", "1 John", "Colossians", "1 Peter", "2 Corinthians", "Daniel", "Joshua", "Deuteronomy",
  "1 Samuel", "Job", "2 Timothy", "1 Thessalonians", "1 Kings", "Ezekiel", "2 Chronicles", "Nehemiah",
  "Esther", "Ruth", "Judges", "Jonah", "Joel", "Malachi", "Habakkuk", "Micah", "2 Kings", "2 Samuel",
].map((n) => BOOKS.findIndex((b) => b.name === n));
const popularity = (book: number) => {
  const i = POPULAR.indexOf(book);
  return i === -1 ? POPULAR.length + book : i;
};

/** The name shown in the box: "Psalm 23", but "Psalms" is the book. */
export const bookLabel = (book: number) => (BOOKS[book].name === "Psalms" ? "Psalm" : BOOKS[book].name);

const clean = (s: string) => s.toLowerCase().replace(/[.']/g, "").replace(/\s+/g, " ").trim();

/** "1 co", "1co", "ii cor" → { ordinal: 1, letters: "co" }. */
function split(typed: string): { ordinal?: number; letters: string } {
  const m = clean(typed).match(/^(1|2|3|i{1,3}|first|second|third)?\s*([a-z][a-z ]*)$/);
  if (!m) return { letters: "" };
  const o = m[1];
  const ordinal = !o ? undefined : /^\d$/.test(o) ? Number(o) : { i: 1, ii: 2, iii: 3, first: 1, second: 2, third: 3 }[o];
  return { ordinal, letters: m[2].trim() };
}

/**
 * Books whose name or short form starts with what's typed, best first: an
 * exact standard abbreviation, then the most preached from. Only books this
 * Bible has (some have no Deuterocanon). Numbered books need their number,
 * though "jo" also lists 1 John after the books without one.
 */
export function suggestBooks(typed: string, shape: BibleShape, limit = 6): number[] {
  const { ordinal, letters } = split(typed);
  if (!letters) return [];
  const found: { book: number; rank: number }[] = [];
  BOOKS.forEach((b, i) => {
    if (shape.chapters(i) === 0) return;
    if (ordinal !== undefined && b.ordinal !== ordinal) return;
    const bare = clean(b.ordinal ? b.name.slice(2) : b.name);
    const forms = [bare, ...b.spoken.map(clean), ...b.abbr.map(clean), clean(b.ordinal ? b.short.slice(2) : b.short)];
    if (!forms.some((f) => f.startsWith(letters))) return;
    const exact = forms.slice(1).includes(letters) || bare === letters;
    // Numbered books typed without their number come after the rest.
    const unnumbered = ordinal === undefined && b.ordinal ? 1 : 0;
    found.push({ book: i, rank: (exact ? 0 : 1000) + unnumbered * 500 + popularity(i) });
  });
  return found.sort((a, b) => a.rank - b.rank).slice(0, limit).map((f) => f.book);
}

/** The book a finished name in the box stands for ("Psalm", "1 John"). */
function bookNamed(text: string, shape: BibleShape): number | undefined {
  const t = clean(text);
  const i = BOOKS.findIndex((b, n) => shape.chapters(n) > 0 && (clean(b.name) === t || clean(bookLabel(n)) === t));
  return i === -1 ? suggestBooks(text, shape, 1)[0] : i;
}

export interface Completion {
  /** The box's new text, or null to let the key type as usual. */
  text: string | null;
  /** Why it didn't complete, for the line under the box. */
  note?: string;
}

/**
 * What Space does to the search box. `pick` is the highlighted suggestion
 * (0 = the first) while a book is being typed.
 */
export function completeOnSpace(query: string, shape: BibleShape, pick = 0): Completion {
  const q = query.replace(/\s+$/, "");
  if (!q) return { text: null };

  // A book being typed: "ps", "1 co", "song of".
  if (/^[1-3]$/.test(q.trim())) return { text: null }; // "1" of "1 John": a space is needed.
  if (!/\d$/.test(q)) {
    const books = suggestBooks(q, shape);
    const book = books[Math.min(pick, books.length - 1)];
    if (book === undefined) return { text: null };
    // One chapter only (Jude, Philemon...): straight to the verse.
    return { text: shape.chapters(book) === 1 ? `${bookLabel(book)} 1:` : `${bookLabel(book)} ` };
  }

  // A chapter: "Psalm 23" → "Psalm 23:".
  let m = q.match(/^(.*?[a-z])\s*(\d+)$/i);
  if (m && !m[1].includes(":")) {
    const book = bookNamed(m[1], shape);
    if (book === undefined) return { text: null };
    const chapter = Number(m[2]);
    const chapters = shape.chapters(book);
    if (chapter < 1 || chapter > chapters) return { text: null, note: `${BOOKS[book].name} has ${chapters} chapter${chapters === 1 ? "" : "s"}.` };
    return { text: `${bookLabel(book)} ${chapter}:` };
  }

  // A verse: "Psalm 23:1" → "Psalm 23:1-", ready for the end of a range.
  m = q.match(/^(.*?[a-z])\s*(\d+):(\d+)$/i);
  if (m) {
    const book = bookNamed(m[1], shape);
    if (book === undefined) return { text: null };
    const chapter = Number(m[2]);
    const verse = Number(m[3]);
    const verses = shape.verses(book, chapter);
    if (verse < 1 || verse > verses) return { text: null, note: `${formatChapter(book, chapter)} has ${verses} verse${verses === 1 ? "" : "s"}.` };
    return { text: `${bookLabel(book)} ${chapter}:${verse}-` };
  }
  return { text: null };
}

const formatChapter = (book: number, chapter: number) => `${bookLabel(book)} ${chapter}`;

// Words a verse opens with that are also a short form of a book: "the lord is
// my shepherd" became "Revelation lord is my shepherd", "he" Hebrews, "i" Isaiah.
const OPENERS = new Set(["the", "so", "he", "it", "i", "a", "is", "o", "son"]);
/** A word a phrase may be starting with: Space only types a space after it (Tab or Enter still takes the book, and "he 11" is Hebrews 11). */
export const mayOpenPhrase = (query: string) => OPENERS.has(clean(query));

const NUMBER_WORDS = "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred and chapter verse verses to through".split(" ");
/** "three sixteen", "twenty thr": a chapter and verse in words (the last still being typed), not words to look for. */
export const numbersInWords = (words: string) => {
  const all = clean(words).split(" ").filter(Boolean);
  return all.length > 0 && all.every((w, i) => (i < all.length - 1 ? NUMBER_WORDS.includes(w) : NUMBER_WORDS.some((n) => n.startsWith(w))));
};

/** Whether the box is still on the book (so the suggestions list applies). */
export const typingBook = (query: string) => /^\s*([1-3]\s*)?[a-z][a-z .']*$/i.test(query) && query.trim().length > 0;

/**
 * A reference typed for keeps (Today's scriptures), read strictly: a book
 * and the numbers exactly as typed, or why it isn't one. parseSearch is
 * forgiving for finding a verse fast ("Romans 17:2" shows Romans 1); a list
 * the sermon follows mustn't hold a verse nobody typed. Null when it isn't
 * a reference at all (words of a verse, say).
 */
export function exactRef(typed: string, shape: BibleShape): { ref: VerseRef } | { note: string } | null {
  const m = typed.trim().match(/^((?:[1-3]\s*)?[a-z][a-z .']*?)\.?\s*(\d[\d\s:.\-–,]*)?$/i);
  if (!m) return null;
  const book = bookNamed(m[1], shape);
  if (book === undefined) return null;
  const nums = (m[2] ?? "").match(/\d+/g)?.map(Number) ?? [];
  const name = bookLabel(book) === "Psalm" ? "Psalms" : bookLabel(book);
  const chapters = shape.chapters(book);
  // One chapter only (Jude): "Jude 3" is verse 3.
  if (chapters === 1 && nums.length === 1) nums.unshift(1);
  // A book alone is still being typed.
  if (!nums.length) return null;
  const [chapter, from, to] = nums;
  if (chapter < 1 || chapter > chapters) return { note: `${name} has ${chapters} chapter${chapters === 1 ? "" : "s"}.` };
  if (from === undefined) return { ref: { book, chapter } };
  const verses = shape.verses(book, chapter);
  const label = `${bookLabel(book)} ${chapter}`;
  if (from < 1 || from > verses || (to !== undefined && (to < from || to > verses))) return { note: `${label} has ${verses} verses.` };
  return { ref: { book, chapter, verseStart: from, verseEnd: to ?? from } };
}
