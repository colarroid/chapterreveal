import { describe, expect, it } from "vitest";
import { bookLookedIn, chapterAsked, clearOne, pickNear, PASSAGE_FIND_SCORE } from "./chapter-find";
import { BOOKS } from "./books";

const hit = (verse: number, score: number) => ({ book: 49, chapter: 2, verse, score });
const book = (name: string) => BOOKS.findIndex((b) => b.name === name);

describe("pickNear", () => {
  // Philippians 2 against the pastor's lines (The Hope Nation Church, 2026-11-29).
  it("offers the verses as near as the nearest", () => {
    expect(pickNear([hit(5, 0.74), hit(3, 0.71), hit(16, 0.678)]).map((h) => h.verse)).toEqual([5, 3]);
  });
  it("one verse when it's clearly the one", () => {
    expect(pickNear([hit(16, 0.889), hit(35, 0.768)]).map((h) => h.verse)).toEqual([16]);
  });
  it("at most three", () => {
    expect(pickNear([hit(1, 0.8), hit(2, 0.79), hit(3, 0.79), hit(4, 0.78)])).toHaveLength(3);
  });
  it("nothing when no verse is near what was said", () => {
    expect(pickNear([hit(1, PASSAGE_FIND_SCORE - 0.1)])).toEqual([]);
  });
});

describe("bookLookedIn", () => {
  it("hears a verse being looked for in a book, any book", () => {
    expect(bookLookedIn("It was Paul that was preaching and I think it's in Philippians.")).toBe(book("Philippians"));
    expect(bookLookedIn("It's somewhere in Proverbs, help me find it")).toBe(book("Proverbs"));
    expect(bookLookedIn("Is it not in Second Corinthians?")).toBe(book("2 Corinthians"));
    expect(bookLookedIn("I think it's in the book of Isaiah")).toBe(book("Isaiah"));
  });
  it("not a book named in passing", () => {
    expect(bookLookedIn("As Paul wrote to the Philippians, we press on.")).toBeNull();
    expect(bookLookedIn("I think it's in your heart")).toBeNull();
    // First or second? Not known.
    expect(bookLookedIn("I think it's in Corinthians")).toBeNull();
  });
});

describe("chapterAsked", () => {
  it("hears a chapter asked for", () => {
    expect(chapterAsked("If you can help me go there, Philippians two,")).toBe(true);
    expect(chapterAsked("Turn with me to Romans chapter eight")).toBe(true);
    expect(chapterAsked("Open your Bibles to John three")).toBe(true);
    expect(chapterAsked("Let's go to Psalm twenty three")).toBe(true);
    expect(chapterAsked("Our text this morning is Isaiah forty")).toBe(true);
  });
  it("not a chapter named in passing", () => {
    expect(chapterAsked("In Romans eight Paul says there is no condemnation")).toBe(false);
    expect(chapterAsked("Psalm twenty three is my favourite")).toBe(false);
    expect(chapterAsked("Turn to your neighbour and say, Philippians two is my portion")).toBe(false);
  });
});

describe("clearOne", () => {
  it("moves only to a verse that is clearly the one", () => {
    expect(clearOne(pickNear([hit(16, 0.889), hit(35, 0.768)]))?.verse).toBe(16);
    // Hope Nation: 2:3 and 2:5 too near each other: cards.
    expect(clearOne(pickNear([hit(3, 0.698), hit(5, 0.687)]))).toBeNull();
    expect(clearOne(pickNear([hit(3, 0.65), hit(9, 0.55)]))).toBeNull();
  });
});
