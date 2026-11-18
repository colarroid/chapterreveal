import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { Translation } from "@/lib/scripture/bible";
import { ReadAlong, readStraightThrough, VerseStart } from "./read-along";
import { withoutRefrain } from "./read-along";

const kjv: Translation = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../public/bibles/kjv.json"), "utf8"));
const MATTHEW = 39;
const verse = (b: number, c: number, v: number) => kjv.books[b][c - 1][v - 1];

/** Reads `text` aloud word by word into a tracker; the word count when it said "near the end". */
function readUntilNext(r: ReadAlong, text: string): number | null {
  const ws = text.split(" ");
  for (let i = 1; i <= ws.length; i++) if (r.heard(ws.slice(0, i).join(" "))) return i;
  return null;
}

describe("reading along a verse", () => {
  it("moves on at the second-to-last word, not before", () => {
    const v13 = verse(MATTHEW, 3, 13); // "Then cometh Jesus from Galilee to Jordan unto John, to be baptized of him." (14 words)
    const n = v13.split(" ").length;
    expect(readUntilNext(new ReadAlong(v13), v13)).toBe(n - 1);
  });

  it("follows each verse of a range in turn", () => {
    for (const v of [13, 14, 15]) {
      const text = verse(MATTHEW, 3, v);
      expect(readUntilNext(new ReadAlong(text), text)).toBe(text.split(" ").length - 1);
    }
  });

  it("follows modern wording and a misheard word", () => {
    const r = new ReadAlong(verse(MATTHEW, 3, 13));
    // Read as many preachers do, with "comes" for "cometh" and "baptised" misheard as "baptist".
    expect(readUntilNext(r, "Then comes Jesus from Galilee to Jordan unto John to be baptist of him")).not.toBeNull();
  });

  it("isn't fooled by the reference or by talk about the verse", () => {
    const r = new ReadAlong(verse(MATTHEW, 3, 13));
    expect(r.heard("Matthew chapter three verse thirteen")).toBe(false);
    expect(r.heard("now look at what John does here")).toBe(false);
    // The end on its own, without the reading leading up to it.
    expect(r.heard("baptized of him")).toBe(false);
  });

  it("places a whole line delivered at once (a slow connection)", () => {
    const text = verse(MATTHEW, 3, 13);
    const r = new ReadAlong(text);
    // Nothing until the transcript arrives, all but the last word in one go.
    expect(r.heard(text.split(" ").slice(0, -1).join(" "))).toBe(true);
  });

  it("doesn't jump far ahead on two words alone", () => {
    const r = new ReadAlong(verse(MATTHEW, 3, 15)); // "...Suffer it to be so now... Then he suffered him."
    expect(r.heard("And Jesus answering said")).toBe(false);
    // Two words from the end, out of nowhere: not enough to skip there.
    expect(r.heard("suffered him")).toBe(false);
  });

  it("carries on across a pause in the reading", () => {
    const r = new ReadAlong(verse(MATTHEW, 3, 13));
    expect(r.heard("Then cometh Jesus from Galilee")).toBe(false);
    // A new line of the transcript after a breath.
    expect(r.heard("to Jordan unto John to be baptized")).toBe(false);
    expect(r.heard("to Jordan unto John to be baptized of")).toBe(true);
  });
});

describe("the next verse, started", () => {
  const v14 = verse(MATTHEW, 3, 14); // "But John forbad him, saying, I have need to be baptized of thee, and comest thou to me?"

  it("is heard once its opening words are said", () => {
    const start = new VerseStart(v14);
    expect(start.heard("to be baptized of him.")).toBe(false);
    expect(start.heard("to be baptized of him. But John forbad")).toBe(false);
    expect(start.heard("to be baptized of him. But John forbad him")).toBe(true);
  });

  it("waits while the preacher explains the verse before", () => {
    const start = new VerseStart(v14);
    expect(start.heard("So you see, Jesus came all the way from Galilee to be baptized. Are you following me?")).toBe(false);
    expect(start.heard("John knew who he was. He didn't want to do it.")).toBe(false);
  });

  it("is heard after the explaining, whenever the reading starts again", () => {
    const start = new VerseStart(v14);
    expect(start.heard("Are you following me? Now, but John forbad him, saying")).toBe(true);
  });
});

describe("a psalm read as call and response (Hope Nation, 2026-11-15)", () => {
  // Psalm 136: every verse ends "for his mercy endureth for ever".
  const ps = (v: number) => verse(18, 136, v);

  it("counts a verse read once the part before the refrain is", () => {
    expect(withoutRefrain(ps(4), ps(5))).toBe("To him who alone doeth great wonders:");
    // Nothing shared: the whole verse.
    expect(withoutRefrain(verse(0, 1, 1), verse(0, 1, 2))).toBe(verse(0, 1, 1));
  });

  it("takes a verse as started only at the words that tell it from the one before", () => {
    const next = new VerseStart(ps(6), ps(5));
    expect(next.heard("to him that")).toBe(false);
    expect(next.heard("to him that stretched")).toBe(true);
    expect(new VerseStart(ps(2), ps(1)).heard("o give thanks unto the")).toBe(false);
    expect(new VerseStart(ps(2), ps(1)).heard("o give thanks unto the God of gods")).toBe(true);
  });
});

describe("reading straight through a verse", () => {
  // Psalm 3:2 (KJV), 17 words: "Many there be which say of my soul, There is no help for him in God. Selah."
  it("counts a verse read at a preacher's pace, even a slow one", () => {
    expect(readStraightThrough(17, 6_000)).toBe(true);
    expect(readStraightThrough(17, 15_000)).toBe(true);
  });
  it("doesn't count one the reader stopped part way through to explain", () => {
    expect(readStraightThrough(17, 40_000)).toBe(false);
  });
});
