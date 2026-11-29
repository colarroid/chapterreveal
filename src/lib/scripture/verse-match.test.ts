import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readVocab, tokenize } from "../../../public/verse-match/tokenize.mjs";
import { CARD_SCORE, CARD_SCORE_NO_CUE, looseQuote, paraphraseCards } from "./verse-match";

const vocab = readVocab(fs.readFileSync(path.join(__dirname, "../../../public/verse-match/vocab.txt"), "utf8"));

describe("tokenize", () => {
  // The numbers the model's own tokenizer (transformers.js) gives these lines.
  it("matches BERT's tokenizer: lowercased, split at punctuation, curly quotes", () => {
    expect(tokenize("The Bible says, “Ask, and ye shall receive.”", vocab)).toEqual([101, 1996, 6331, 2758, 1010, 1523, 3198, 1010, 1998, 6300, 4618, 4374, 1012, 1524, 102]);
  });
  it("splits a long name into pieces and takes the accents off", () => {
    expect(tokenize("Habakkuk 2:3 — naïve café", vocab)).toEqual([101, 5292, 3676, 19658, 6968, 1016, 1024, 1017, 1517, 15743, 7668, 102]);
  });
  it("keeps to 512", () => {
    const ids = tokenize("amen ".repeat(600), vocab);
    expect(ids).toHaveLength(512);
    expect(ids[511]).toBe(102);
  });
});

describe("looseQuote", () => {
  const hit = (score: number) => ({ book: 58, chapter: 4, verse: 3, score });
  it("offers the nearest verse when it is close enough", () => {
    expect(looseQuote([hit(CARD_SCORE + 0.01), hit(0.7)])).toEqual(hit(CARD_SCORE + 0.01));
  });
  it("offers nothing below the line, or before it has loaded", () => {
    expect(looseQuote([hit(CARD_SCORE - 0.01)])).toBeNull();
    expect(looseQuote(null)).toBeNull();
    expect(looseQuote([])).toBeNull();
  });
});

describe("paraphraseCards", () => {
  const at = (book: number, chapter: number, verse: number, score: number) => ({ book, chapter, verse, score });
  it("ranks the passage in view first: 'launch into the deep' in a sermon on Luke 5", () => {
    // Matthew 15:15 nearest over the whole Bible; Luke 5:4 is what was meant.
    const hits = [at(39, 15, 15, 0.788), at(41, 5, 4, 0.772), at(42, 21, 6, 0.75)];
    expect(paraphraseCards(hits, true, [{ book: 41, chapter: 5 }]).map((h) => `${h.chapter}:${h.verse}`)[0]).toBe("5:4");
  });
  it("offers up to three as near as each other", () => {
    const hits = [at(1, 1, 1, 0.82), at(1, 1, 2, 0.81), at(2, 1, 1, 0.8), at(3, 1, 1, 0.795), at(4, 1, 1, 0.7)];
    expect(paraphraseCards(hits, true)).toHaveLength(3);
    expect(paraphraseCards([at(1, 1, 1, 0.9), at(2, 2, 2, 0.8)], true)).toHaveLength(1);
  });
  it("needs 0.86 without a scripture cue", () => {
    expect(paraphraseCards([at(18, 66, 8, 0.835)], false)).toEqual([]);
    expect(paraphraseCards([at(18, 118, 17, CARD_SCORE_NO_CUE + 0.01)], false)).toHaveLength(1);
    expect(paraphraseCards([at(18, 66, 8, 0.78)], true)).toHaveLength(1);
  });
});

