import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import type { Translation } from "./bible";
import { paraphraseCards, type VerseHit } from "./verse-match";
import { contentWords, WordOverlap } from "./word-overlap";

const load = (id: string): Translation => JSON.parse(fs.readFileSync(path.join(__dirname, `../../../data/bibles/${id}.json`), "utf8"));
const hit = ([book, chapter, verse, score]: number[]): VerseHit => ({ book, chapter, verse, score });
const at = (h: VerseHit) => `${h.book}:${h.chapter}:${h.verse}`;

let words: WordOverlap;
beforeAll(async () => {
  words = await WordOverlap.build([load("kjv"), load("bsb")], async () => {});
});

describe("WordOverlap", () => {
  it("reads old words as today's", () => {
    expect(contentWords("David waxed stronger and stronger")).toEqual(contentWords("David grew stronger and stronger"));
    expect(contentWords("He that loveth thee")).toEqual(contentWords("He that loves you"));
  });

  it("finds what was said in the verse that says it (2 Samuel 3:1), not in one that only sounds like it", () => {
    const said = "The Bible says, David grew stronger and stronger.";
    expect(words.cover(said, { book: 9, chapter: 3, verse: 1 })).toBeGreaterThan(0.5);
    expect(words.cover(said, { book: 12, chapter: 11, verse: 10 })).toBeLessThan(0.2);
  });
});

// Lines of the held-out sermons (hand-labelled 2026-11-29), with the meaning model's own scores.
describe("paraphraseCards, the words checked", () => {
  it("offers a verse quoted with no cue that fell just short (Genesis 17:5)", () => {
    const said = "Your name will no longer be Abram but Abraham.";
    const hits = [[0, 17, 5, 0.8369], [0, 32, 28, 0.74], [15, 9, 7, 0.7389], [12, 1, 27, 0.7237], [0, 35, 10, 0.7204], [0, 17, 15, 0.7144]].map(hit);
    expect(paraphraseCards(hits, false)).toEqual([]);
    expect(paraphraseCards(hits, false, [], (h) => words.cover(said, h)).map(at)[0]).toBe("0:17:5");
  });

  it("puts the verse whose words were said first (Hebrews 12:6)", () => {
    const said = "The Bible says it is the one that the Lord loves that he chastises.";
    const hits = [[57, 12, 6, 0.7669], [19, 15, 9, 0.7634], [45, 1, 31, 0.7312], [22, 49, 7, 0.7292], [4, 11, 1, 0.7218], [46, 10, 17, 0.7212]].map(hit);
    expect(paraphraseCards(hits, true)).toEqual([]);
    expect(paraphraseCards(hits, true, [], (h) => words.cover(said, h)).map(at)[0]).toBe("57:12:6");
  });

  it("no longer offers worship that only sounds like a verse", () => {
    const said = "We give you the praise and glory.";
    const hits = [[51, 2, 20, 0.8795], [12, 29, 13, 0.8019], [18, 66, 8, 0.7857], [48, 1, 6, 0.7848], [18, 126, 3, 0.7799]].map(hit);
    expect(paraphraseCards(hits, false)).toHaveLength(1);
    expect(paraphraseCards(hits, false, [], (h) => words.cover(said, h))).toEqual([]);
  });
});
