import { describe, expect, it } from "vitest";
import { buildSlides, mergedAt, slideForVerse, versesFor, type Translation } from "./bible";

// A translation that prints verses as paragraphs (The Message: Isaiah 45:1-5 is one). Made-up wording.
const para = "God's word to the one he chose, " + "a long paragraph read through, ".repeat(30) + "and the end of it.";
const isaiah = (verses: string[]): Translation => {
  const books: string[][][] = Array.from({ length: 66 }, () => []);
  books[22] = Array.from({ length: 45 }, () => []);
  books[22][44] = verses;
  return { id: "msg", name: "Message", books } as unknown as Translation;
};
// Stored once, starting "1-5", the verses after it empty; and as the paragraph in each of its verses.
const prefixed = isaiah([`1-5 ${para}`, "", "", "", "", "Verse six on its own.", "Verse seven."]);
const repeated = isaiah([para, para, para, para, para, "Verse six on its own.", "Verse seven."]);

describe("verses printed as one paragraph (The Habitat Church, 2026-12-06)", () => {
  for (const [name, t] of [["starting '1-5'", prefixed], ["the paragraph in each verse", repeated]] as const) {
    it(`finds the block, ${name}`, () => {
      expect(mergedAt(t, 22, 45, 3)).toMatchObject({ from: 1, to: 5 });
      expect(mergedAt(t, 22, 45, 3)!.text.startsWith("God's word")).toBe(true);
      expect(mergedAt(t, 22, 45, 6)).toBeNull();
    });

    it(`gives it once, labelled 1-5, wherever the reference starts in it, ${name}`, () => {
      const vs = versesFor(t, { book: 22, chapter: 45, verseStart: 2, verseEnd: 7 });
      expect(vs.map((v) => [v.verse, v.through ?? v.verse])).toEqual([[1, 5], [6, 6], [7, 7]]);
      const slides = buildSlides(t, { book: 22, chapter: 45, verseStart: 3, verseEnd: 3 });
      expect(slides[0].label).toMatch(/^Isaiah 45:1-5 \(1\/\d\)$/);
      expect(slides.every((s) => !s.lines[0].text.startsWith("1-5"))).toBe(true);
    });

    it(`'verse three', 'four', 'five' move on through it, not the same slide each time, ${name}`, () => {
      const slides = buildSlides(t, { book: 22, chapter: 45, verseStart: 1, verseEnd: 1 });
      expect(slides.length).toBeGreaterThan(1);
      const at = [1, 3, 4, 5].map((v) => slideForVerse(slides, v));
      expect(at[0]).toBe(0);
      expect(at[3]).toBe(slides.length - 1);
      expect(at.every((x, i) => i === 0 || x >= at[i - 1])).toBe(true);
      expect(new Set(at).size).toBeGreaterThan(2);
    });
  }
});
