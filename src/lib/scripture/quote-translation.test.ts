import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { Translation } from "./bible";
import { bestQuote, VerseTextIndex } from "./verse-text";

const load = (id: string): Translation => JSON.parse(fs.readFileSync(path.join(__dirname, `../../../public/bibles/${id}.json`), "utf8"));
const kjv = load("kjv");
const bsb = load("bsb");
const JOHN = 42;
const text = (t: Translation, c: number, v: number) => t.books[JOHN][c - 1][v - 1];
// Reading in John 3, verse 15 up: the next verse is being read.
const places = { current: { book: JOHN, chapter: 3, verse: 15 }, named: null, recent: [] };

describe("a quote in another translation's wording", async () => {
  const kjvIndex = await VerseTextIndex.build(kjv);
  const bsbIndex = await VerseTextIndex.build(bsb);

  it("shows in the translation whose words were said", () => {
    // BSB on screen, John 3:16 read from the KJV.
    const found = bestQuote([{ index: bsbIndex, id: "bsb" }, { index: kjvIndex, id: "kjv" }], text(kjv, 3, 16), places);
    expect(found?.hit).toMatchObject({ book: JOHN, chapter: 3, verse: 16 });
    expect(found?.translation).toBe("kjv");
  });

  it("stays in the one on screen when it's read in that one", () => {
    const found = bestQuote([{ index: kjvIndex, id: "kjv" }, { index: bsbIndex, id: "bsb" }], text(kjv, 3, 16), places);
    expect(found?.translation).toBe("kjv");
    const bsbRead = bestQuote([{ index: bsbIndex, id: "bsb" }, { index: kjvIndex, id: "kjv" }], text(bsb, 3, 16), places);
    expect(bsbRead?.translation).toBe("bsb");
  });
});
