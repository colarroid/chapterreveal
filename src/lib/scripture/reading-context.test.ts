import { describe, expect, it } from "vitest";
import { KJV_SHAPE } from "./kjv-shape";
import { contextAfterReading, detectWithCarry, formatRef, READING_SETS_CHAPTER } from "./parser";

// The Habitat Church, 2026-11-25: Genesis 22:6 was on screen and read word
// for word, but the reference had been heard as "Genesis twenty six twenty
// two, five, six", and "Verse seven." put up Genesis 26:7.
describe("a verse read word for word sets the chapter for follow-ups", () => {
  const named = detectWithCarry("Genesis twenty six twenty two, five, six.", KJV_SHAPE, {}, null).context;
  const read = { ref: { book: 0, chapter: 22, verseStart: 6 }, confidence: 0.9 };

  it("the misheard chapter alone sends 'verse seven' to the wrong place, as it did", () => {
    expect(named.chapter).toBe(26);
    expect(detectWithCarry("Verse seven.", KJV_SHAPE, named, null).detections.map((d) => formatRef(d.ref))).toEqual(["Genesis 26:7"]);
  });

  it("once the reading is recognised, 'verse seven' is the chapter being read", () => {
    const ctx = contextAfterReading(named, read);
    expect(detectWithCarry("Verse seven.", KJV_SHAPE, ctx, null).detections.map((d) => formatRef(d.ref))).toEqual(["Genesis 22:7"]);
  });

  it("only a sure reading moves it", () => {
    expect(contextAfterReading(named, { ...read, confidence: READING_SETS_CHAPTER - 0.1 })).toBe(named);
    expect(contextAfterReading(named, null)).toBe(named);
  });
});

// Sons of God is Zion, 2026-11-15: "First Timothy six verse twelve", heard
// with the "First" at the end of the line and Nehemiah named just before.
describe("a chapter and verse right after a book's name are that book's", () => {
  it("doesn't put them in the book named before it", () => {
    const res = detectWithCarry("Last one, Nehemiah, Timothy six verse twelve. First", KJV_SHAPE, {}, null);
    expect(res.detections.map((d) => formatRef(d.ref))).not.toContain("Nehemiah 6:12");
  });
  it("still reads '51 verse 7' in the book in hand", () => {
    const ctx = detectWithCarry("Let's get back to the scripture there in Isaiah", KJV_SHAPE, {}, null).context;
    expect(detectWithCarry("that we saw fifty-one verse seven", KJV_SHAPE, ctx, null).detections.map((d) => formatRef(d.ref))).toEqual(["Isaiah 51:7"]);
  });
});
