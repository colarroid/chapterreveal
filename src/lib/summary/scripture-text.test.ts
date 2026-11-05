import { describe, expect, it } from "vitest";
import { verseText, type BibleBooks } from "./scripture-text";

const books: BibleBooks = [[["one", "two", "three"], ["", "second"]]];

describe("verseText", () => {
  it("keeps one verse", () => {
    expect(verseText(books, { book: 0, chapter: 1, verse_start: 2, verse_end: null })).toBe("two");
  });
  it("joins a range", () => {
    expect(verseText(books, { book: 0, chapter: 1, verse_start: 1, verse_end: 3 })).toBe("one two three");
  });
  it("skips a verse the translation leaves out", () => {
    expect(verseText(books, { book: 0, chapter: 2, verse_start: 1, verse_end: 2 })).toBe("second");
  });
  it("keeps nothing for a whole chapter or a place that isn't there", () => {
    expect(verseText(books, { book: 0, chapter: 1, verse_start: null, verse_end: null })).toBeNull();
    expect(verseText(books, { book: 3, chapter: 1, verse_start: 1, verse_end: 1 })).toBeNull();
    expect(verseText(books, { book: 0, chapter: 1, verse_start: 9, verse_end: 9 })).toBeNull();
  });
  it("stops a very long range", () => {
    const long: BibleBooks = [[Array.from({ length: 50 }, (_, i) => `v${i + 1}`)]];
    expect(verseText(long, { book: 0, chapter: 1, verse_start: 1, verse_end: 50 })?.split(" ")).toHaveLength(30);
  });
});
