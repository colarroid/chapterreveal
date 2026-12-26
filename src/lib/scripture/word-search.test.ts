import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { Translation } from "./bible";
import { formatRef } from "./parser";
import { findByWords, findTyped, scopeOf } from "./word-search";

const kjv: Translation = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../data/bibles/kjv.json"), "utf8"));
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

describe("findTyped: a book and chapter, then words", () => {
  const top = (typed: string) => {
    const [h] = findTyped(typed, kjv);
    return h ? formatRef(h.ref) : null;
  };
  it("looks in the chapter named", () => {
    expect(top("John 3 so loved the world")).toBe("John 3:16");
    expect(top("Romans 8 all things work")).toBe("Romans 8:28");
    expect(top("in Romans chapter 8 where it says more than conquerors")).toBe("Romans 8:37");
    expect(top("1 cor 13 suffereth long")).toBe("1 Corinthians 13:4");
    expect(top("Genesis 1 let there be light")).toBe("Genesis 1:3");
  });
  it("takes one word inside a chapter", () => {
    expect(top("John 3 born")).toBe("John 3:3");
  });
  it("looks in a whole book with no chapter", () => {
    expect(top("Philippians through christ which strengtheneth")).toBe("Philippians 4:13");
  });
  it("still finds words with no book", () => {
    expect(top("the lord is my shepherd")).toBe("Psalm 23:1");
  });
  it("gives the chapter's verses in order", () => {
    expect(findTyped("Psalm 23 thou", kjv).map((h) => h.ref.verseStart)).toEqual([4, 5]);
  });
});

describe("scopeOf", () => {
  it("reads the book and chapter", () => {
    expect(scopeOf("song of songs 2 rose of sharon", kjv)).toMatchObject({ words: "rose of sharon" });
    expect(scopeOf("John 99 love", kjv)).toBeNull();
    expect(scopeOf("the lord is my shepherd", kjv)).toBeNull();
  });
});

describe("a phrase with a word that isn't the Bible's", () => {
  const typed = (t: string) => findTyped(t, kjv).map((h) => formatRef(h.ref));
  it("finds the closest verse (Harvesting Faith, 2026-12-25: nothing was found)", () => {
    expect(typed("flesh and blood shall not inherit")[0]).toBe("1 Corinthians 15:50");
    expect(typed("weapon formed against us shall prosper")[0]).toBe("Isaiah 54:17");
  });
  it("still finds nothing for words that aren't in the Bible, or too few", () => {
    expect(typed("please move the projector screen")).toEqual([]);
    expect(typed("sunday service")).toEqual([]);
  });
  it("is quick enough to run as you type", () => {
    findTyped("warm up the cache", kjv);
    const t = performance.now();
    for (let i = 0; i < 10; i++) findTyped("flesh and blood shall not inherit", kjv);
    expect((performance.now() - t) / 10).toBeLessThan(60);
  });
});
