import { describe, expect, it } from "vitest";
import { uniqueVerses, verseText, type BibleBooks } from "./scripture-text";

const books: BibleBooks = [[["one", "two", "three"], ["", "second"]]];

describe("uniqueVerses", () => {
  const v = (label: string, chapter: number, verse_start: number | null, verse_end: number | null = null) => ({ label, translation: "kjv", book: 0, chapter, verse_start, verse_end });
  const labels = (list: ReturnType<typeof v>[]) => uniqueVerses(list).map((x) => x.label);

  it("takes the slide numbers off a long verse, and keeps it once", () => {
    expect(labels([v("Job 1:5 (1/2)", 1, 5), v("Job 1:5 (2/2)", 1, 5)])).toEqual(["Job 1:5"]);
  });
  it("keeps the range, not the verse inside it", () => {
    expect(labels([v("1 Timothy 2:1", 2, 1), v("1 Timothy 2:1-2", 2, 1, 2)])).toEqual(["1 Timothy 2:1-2"]);
  });
  it("keeps verses elsewhere, in the order they were shown", () => {
    expect(labels([v("John 3:16", 3, 16), v("John 1:1", 1, 1), v("John 3:18", 3, 18)])).toEqual(["John 3:16", "John 1:1", "John 3:18"]);
  });
  it("leaves a whole chapter alone", () => {
    expect(labels([v("Psalm 23", 23, null), v("Psalm 23:1", 23, 1)])).toEqual(["Psalm 23", "Psalm 23:1"]);
  });
});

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
