import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { Translation } from "./bible";
import { VerseTextIndex } from "./verse-text";

const kjv: Translation = { ...JSON.parse(fs.readFileSync(path.join(__dirname, "../../../public/bibles/kjv.json"), "utf8")), id: "kjv" };

describe("a verse index kept as bytes", () => {
  it("matches exactly what the index it was kept from matches, and reads back fast", async () => {
    const built = await VerseTextIndex.build(kjv, Infinity);
    const bytes = built.toBytes();
    const t = performance.now();
    const back = VerseTextIndex.fromBytes(bytes)!;
    const ms = performance.now() - t;
    for (const heard of ["for god so loved the world that he gave his only begotten son", "the lord is my shepherd i shall not want", "and we know that all things work together for good", "in the beginning was the word and the word was with god"]) {
      expect(back.match(heard)).toEqual(built.match(heard));
      expect(back.match(heard, { book: 42, chapter: 3, verse: 15 })).toEqual(built.match(heard, { book: 42, chapter: 3, verse: 15 }));
    }
    expect(ms).toBeLessThan(100);
    console.log(`kept: ${(bytes.byteLength / 1e6).toFixed(1)} MB, read back in ${ms.toFixed(1)} ms`);
  }, 60_000);
  it("refuses bytes that aren't a whole index", () => {
    expect(VerseTextIndex.fromBytes(new ArrayBuffer(4))).toBeNull();
    expect(VerseTextIndex.fromBytes(new ArrayBuffer(64))).toBeNull();
  });
});
