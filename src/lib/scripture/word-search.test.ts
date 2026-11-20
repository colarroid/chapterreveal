import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { Translation } from "./bible";
import { formatRef } from "./parser";
import { findByWords } from "./word-search";

const kjv: Translation = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../public/bibles/kjv.json"), "utf8"));
const first = (typed: string) => {
  const [h] = findByWords(typed, kjv);
  return h ? formatRef(h.ref) : null;
};

describe("findByWords", () => {
  it("finds well-known verses from a few of their words", () => {
    expect(first("the lord is my shepherd")).toBe("Psalm 23:1");
    expect(first("all things work together for good")).toBe("Romans 8:28");
    expect(first("god so loved the world")).toBe("John 3:16");
  });
  it("takes an unfinished last word", () => {
    expect(first("i can do all things through chr")).toBe("Philippians 4:13");
  });
  it("needs more than a word", () => {
    expect(findByWords("love", kjv)).toEqual([]);
  });
  it("is quick enough to run as you type", () => {
    findByWords("warm up the cache", kjv);
    const t = performance.now();
    for (let i = 0; i < 10; i++) findByWords("the peace of god which passeth", kjv);
    expect((performance.now() - t) / 10).toBeLessThan(40);
  });
});
