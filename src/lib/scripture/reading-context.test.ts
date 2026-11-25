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
