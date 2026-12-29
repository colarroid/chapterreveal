import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { shapeOf, type Translation } from "./bible";
import { detectWithCarry, formatRef, type ParseContext } from "./parser";
import { shakyAfter, shakyFollowup, type ShakyChapter } from "./unsure-followup";

const bible = shapeOf(JSON.parse(fs.readFileSync(path.join(process.cwd(), "data/bibles/kjv.json"), "utf8")) as Translation);
const heard = (text: string, ctx: ParseContext = {}) => detectWithCarry(text, bible, ctx, null);
const refs = (text: string, ctx?: ParseContext) => heard(text, ctx).detections.map((d) => `${formatRef(d.ref)} ${d.confidence >= 0.8 ? "clear" : "likely"}`);
const JOHN6 = { book: 42, chapter: 6 };

describe("a numbered book named without its number (Habitat, 2026-12-27)", () => {
  it("is the one that has the place", () => {
    expect(refs("Circle Corinthians fourteen verse five.", JOHN6)).toEqual(["1 Corinthians 14:5 clear"]);
    expect(refs("As Peter chapter five verse seven said", JOHN6)).toEqual(["1 Peter 5:7 clear"]);
  });
  it("is the one in hand, or a card when either would do", () => {
    expect(refs("Corinthians five verse seven", { book: 46, chapter: 4 })).toEqual(["2 Corinthians 5:7 clear"]);
    expect(refs("Corinthians five verse seven", JOHN6)).toEqual(["1 Corinthians 5:7 likely"]);
  });
  it("leaves numbered books, John and people's names as they were", () => {
    expect(refs("First Corinthians thirteen verse four")).toEqual(["1 Corinthians 13:4 clear"]);
    expect(refs("Second Corinthians five verse seven")).toEqual(["2 Corinthians 5:7 clear"]);
    expect(refs("John three sixteen")).toEqual(["John 3:16 clear"]);
    expect(refs("Peter, two of them came")).toEqual([]);
    expect(refs("Timothy was sixteen", JOHN6)).toEqual([]);
  });
});

describe("a chapter nobody clearly named", () => {
  const through = (lines: string[], ctx: ParseContext, shaky: ShakyChapter | null) => {
    let out: string[] = [];
    for (const text of lines) {
      const r = heard(text, ctx);
      const dets = r.detections.map((d) => shakyFollowup(d, shaky, text));
      shaky = shakyAfter(shaky, ctx, dets);
      ctx = r.context;
      out = dets.map((d) => `${formatRef(d.ref)} ${d.confidence >= 0.8 ? "clear" : "likely"}`);
    }
    return out;
  };
  const PROVERBS = { book: 19, chapter: 16 };
  it("from a verse known by its words: opening the Bible to 'verse four' is a card, 'verse nineteen' goes up", () => {
    const words: ShakyChapter = { ...PROVERBS, from: "words" };
    expect(through(["Let's open our Bibles to verse four."], PROVERBS, words)).toEqual(["Proverbs 16:4 likely"]);
    expect(through(["Verse nineteen."], PROVERBS, words)).toEqual(["Proverbs 16:19 clear"]);
    expect(through(["Let's open our Bibles to verse four."], PROVERBS, null)).toEqual(["Proverbs 16:4 clear"]);
  });
  it("from a card: its next verses are cards too, until a passage is named", () => {
    const unsure: ShakyChapter = { book: 42, chapter: 5, from: "unsure" };
    expect(through(["Verse forty."], { book: 42, chapter: 5 }, unsure)).toEqual(["John 5:40 likely"]);
    expect(through(["John chapter five verse seven.", "Verse forty."], { book: 42, chapter: 5 }, unsure)).toEqual(["John 5:40 clear"]);
    expect(shakyAfter(null, JOHN6, [{ ref: { book: 42, chapter: 5, verseStart: 7 }, start: 0, end: 1, confidence: 0.75, kind: "followup" }])).toEqual(unsure);
  });
});
