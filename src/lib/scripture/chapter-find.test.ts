import { describe, expect, it } from "vitest";
import { bestInChapter, CHAPTER_FIND_SCORE } from "./chapter-find";

describe("bestInChapter", () => {
  // Philippians 2 against the pastor's lines (The Hope Nation Church, 2026-11-29):
  // 2:5 0.740, 2:3 0.710, 2:16 0.678.
  it("offers the verses as near as the nearest", () => {
    const scores = Array.from({ length: 30 }, () => 0.5);
    scores[4] = 0.74;
    scores[2] = 0.71;
    scores[15] = 0.678;
    expect(bestInChapter(scores).map((h) => h.verse)).toEqual([5, 3]);
  });
  it("at most three", () => {
    expect(bestInChapter([0.8, 0.79, 0.79, 0.78, 0.78])).toHaveLength(3);
  });
  it("one verse when it's clearly the one", () => {
    const scores = Array.from({ length: 36 }, () => 0.6);
    scores[15] = 0.889;
    scores[34] = 0.768;
    expect(bestInChapter(scores).map((h) => h.verse)).toEqual([16]);
  });
  it("nothing when no verse is near what was said", () => {
    expect(bestInChapter([CHAPTER_FIND_SCORE - 0.1, 0.4, 0.3])).toEqual([]);
  });
});
