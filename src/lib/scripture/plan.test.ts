import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { shapeOf, type Translation } from "./bible";
import { detect, formatRef } from "./parser";
import { inPlan, inPlannedTranslation, joinEntry, planKeyterms, readPlanned, splitEntry, withPlan } from "./plan";
import { quoteConfidence, VerseTextIndex, quotePlaces } from "./verse-text";

const kjv: Translation = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../data/bibles/kjv.json"), "utf8"));
const bible = shapeOf(kjv);
const plan = readPlanned(["Psalm 23", "John 3:16-18", "Isaiah 6:1-4", "not a verse"], bible).map((p) => p.ref);

describe("today's scriptures", () => {
  it("reads the passages written, leaving out what isn't one", () => {
    expect(plan.map(formatRef)).toEqual(["Psalm 23", "John 3:16-18", "Isaiah 6:1-4"]);
  });

  it("knows a verse of them: any verse of a chapter planned, within a range planned", () => {
    expect(inPlan({ book: 18, chapter: 23, verseStart: 4 }, plan)).toBe(true);
    expect(inPlan({ book: 42, chapter: 3, verseStart: 17 }, plan)).toBe(true);
    expect(inPlan({ book: 42, chapter: 3, verseStart: 5 }, plan)).toBe(false);
    expect(inPlan({ book: 22, chapter: 6, verseStart: 1, verseEnd: 4 }, plan)).toBe(true);
  });

  it("makes a Likely reference to them Clear, and leaves the rest alone", () => {
    // "Can we read twenty three together?" (Likely, 0.75) in Psalm 23... as planned: Clear.
    const read = { ref: { book: 18, chapter: 23, verseStart: 4 }, start: 0, end: 5, confidence: 0.75, kind: "followup" as const };
    expect(withPlan(read, plan)).toMatchObject({ confidence: 0.9, planned: true });
    const elsewhere = { ...read, ref: { book: 18, chapter: 91, verseStart: 4 } };
    expect(withPlan(elsewhere, plan).confidence).toBe(0.75);
    // A chapter on its own stays a chapter (never shown by itself).
    expect(withPlan({ ...read, ref: { book: 18, chapter: 23 }, confidence: 0.55 }, plan).confidence).toBe(0.55);
  });

  it("takes a planned verse read without its reference as Clear", async () => {
    const index = await VerseTextIndex.build(kjv, Infinity);
    const places = { current: null, named: null, recent: [], planned: plan };
    const heard = "Woe is me! for I am undone; because I am a man of unclean lips";
    const hit = quotePlaces(places).map((p) => index.match(heard, p)).find((h) => h?.confident)!;
    expect(hit).toMatchObject({ book: 22, chapter: 6, verse: 5 });
    // Isaiah 6:5 is just past the plan's 6:1-4: not planned.
    expect(quoteConfidence(hit, places)).not.toBe(0.9);
    const read = "And one cried unto another, and said, Holy, holy, holy, is the LORD of hosts";
    const hit3 = quotePlaces(places).map((p) => index.match(read, p)).find((h) => h?.confident)!;
    expect(hit3).toMatchObject({ book: 22, chapter: 6, verse: 3 });
    expect(quoteConfidence(hit3, places)).toBe(0.9);
  });

  it("gives the transcriber the passages' distinctive words", () => {
    const words = planKeyterms(plan, kjv);
    expect(words.length).toBeGreaterThan(5);
    expect(words.length).toBeLessThanOrEqual(20);
    expect(words).toContain("seraphims");
  });

  it("is a no-op with no plan", () => {
    const d = detect("Romans eight twenty eight", bible).detections[0];
    expect(withPlan(d, [])).toBe(d);
  });
});

describe("a translation chosen for a passage", () => {
  const shapeOnly = bible;
  it("is stored after an @, and lists saved without one read as before", () => {
    expect(splitEntry("Romans 8:28 @nkjv")).toEqual({ text: "Romans 8:28", translation: "nkjv" });
    expect(splitEntry("Psalm 23")).toEqual({ text: "Psalm 23" });
    expect(joinEntry("Romans 8:28", "nlt")).toBe("Romans 8:28 @nlt");
    expect(readPlanned(["Romans 8:28 @nkjv", "Psalm 23"], shapeOnly).map((p) => p.translation)).toEqual(["nkjv", undefined]);
    expect(readPlanned(["Romans 8:28 @nkjv"], shapeOnly).length).toBe(1);
  });
  it("is given to a reference to the passage, never to words read aloud from another translation", () => {
    const planned = readPlanned(["Romans 8:28 @nkjv"], shapeOnly);
    const named = { ref: { book: 44, chapter: 8, verseStart: 28 }, start: 0, end: 10, confidence: 0.95, kind: "explicit" as const };
    expect(inPlannedTranslation(named, planned).translation).toBe("nkjv");
    expect(inPlannedTranslation({ ...named, kind: "quote" }, planned).translation).toBeUndefined();
    expect(inPlannedTranslation({ ...named, translation: "nlt" }, planned).translation).toBe("nlt");
    expect(inPlannedTranslation({ ...named, ref: { book: 44, chapter: 9, verseStart: 1 } }, planned).translation).toBeUndefined();
  });
});
