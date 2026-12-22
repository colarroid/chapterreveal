import { describe, expect, it } from "vitest";
import { isFaint, lookKept, sameVerse, shownPoints, type SermonPoint } from "./console-parts";

describe("rows folded away: what the AI turned down or wasn't sure of", () => {
  const list: SermonPoint[] = [
    { label: "Sermon title", title: "The temple of God", sermonTitle: {} },
    { label: "Point 1", title: "Our conversation" },
    { label: "Point 2", title: "Number one, my door was locked", untitled: "AI said it was the testimonies, not the sermon", faint: true },
    { label: "Point 3", title: "Our thought patterns", faint: true, byHand: true },
  ];
  it("folds away a faint row, not one the operator edited", () => {
    expect(list.map(isFaint)).toEqual([false, false, true, false]);
  });
  it("leaves faint rows and the title out of Show all", () => {
    expect(shownPoints(list).map((p) => p.label)).toEqual(["Point 1", "Point 3"]);
  });
});

describe("the AI's answer on a card, when its verse is heard again", () => {
  const no = { look: "no" as const, confidence: 0.7 };
  it("stays folded for the same faint words", () => expect(lookKept(no, { kind: "quote", confidence: 0.7 })).toBe("no"));
  it("comes back when the verse is named, or heard more surely", () => {
    expect(lookKept(no, { kind: "explicit", confidence: 0.7 })).toBeUndefined();
    expect(lookKept(no, { kind: "quote", confidence: 0.75 })).toBeUndefined();
  });
  it("keeps a yes, and has nothing to keep for a new card", () => {
    expect(lookKept({ look: "yes", confidence: 0.7 }, { kind: "quote", confidence: 0.7 })).toBe("yes");
    expect(lookKept(undefined, { kind: "quote", confidence: 0.7 })).toBeUndefined();
  });
});

it("knows one verse named and heard in its words as the same", () => {
  const named = { book: 18, chapter: 23, verseStart: 6, verseEnd: 6 };
  expect(sameVerse(named, { book: 18, chapter: 23, verseStart: 6 })).toBe(true);
  expect(sameVerse(named, { book: 18, chapter: 23, verseStart: 5, verseEnd: 6 })).toBe(false);
});
