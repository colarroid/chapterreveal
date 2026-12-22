import { describe, expect, it } from "vitest";
import { BOOKS } from "./books";
import { formatRef, parseSearch, type BibleShape } from "./parser";
import { KJV_SHAPE } from "./kjv-shape";
import { completeOnSpace, exactRef, mayOpenPhrase, numbersInWords, suggestBooks, typingBook } from "./search-complete";

// A 66-book Bible: Psalms has 150 chapters, Jude 1, everything else 10 with 20 verses.
const shape: BibleShape = {
  chapters: (b) => (b >= 66 ? 0 : BOOKS[b].name === "Psalms" ? 150 : ["Jude", "Obadiah", "Philemon", "2 John", "3 John"].includes(BOOKS[b].name) ? 1 : 10),
  verses: (b, c) => (BOOKS[b].name === "Psalms" && c === 23 ? 6 : 20),
};
const name = (i: number) => BOOKS[i].name;
const space = (q: string, pick = 0) => completeOnSpace(q, shape, pick);

describe("verse search type-ahead", () => {
  it("completes the book on Space, waiting for the chapter", () => {
    expect(space("ps").text).toBe("Psalm ");
    expect(space("Gen").text).toBe("Genesis ");
    expect(space("1 co").text).toBe("1 Corinthians ");
    expect(space("1co").text).toBe("1 Corinthians ");
    expect(space("2 ti").text).toBe("2 Timothy ");
    expect(space("song").text).toBe("Song of Solomon ");
  });

  it("goes straight to the verse for one-chapter books", () => {
    expect(space("jude").text).toBe("Jude 1:");
    expect(space("phm").text).toBe("Philemon 1:");
  });

  it("then the chapter, waiting for the verse", () => {
    expect(space("Psalm 23").text).toBe("Psalm 23:");
    expect(space("ps 23").text).toBe("Psalm 23:");
    expect(space("1 Corinthians 3").text).toBe("1 Corinthians 3:");
  });

  it("then the verse, ready for a range", () => {
    expect(space("Psalm 23:1").text).toBe("Psalm 23:1-");
  });

  it("says why when the chapter or verse doesn't exist", () => {
    expect(space("Genesis 51")).toEqual({ text: null, note: "Genesis has 10 chapters." });
    expect(space("Psalm 23:9")).toEqual({ text: null, note: "Psalm 23 has 6 verses." });
  });

  it("knows a word a phrase opens with from a book's short form", () => {
    for (const w of ["the", "The", "he", "so", "it", "I", "a", "is", "O"]) expect(mayOpenPhrase(w), w).toBe(true);
    for (const w of ["ps", "heb", "isa", "act", "1 co", "am", "ro", "the r"]) expect(mayOpenPhrase(w), w).toBe(false);
    // Given its chapter, it's the book after all.
    expect(space("he 9").text).toBe("Hebrews 9:");
  });

  it("knows a chapter and verse in words from words to look for", () => {
    for (const w of ["three", "three sixteen", "twenty thr", "chapter three verse six"]) expect(numbersInWords(w), w).toBe(true);
    for (const w of ["", "so loved", "three days", "the one", "in"]) expect(numbersInWords(w), w).toBe(false);
  });

  it("leaves Space alone when there's nothing to complete", () => {
    expect(space("1").text).toBeNull();
    expect(space("Psalm 23:1-4").text).toBeNull();
    expect(space("xyz").text).toBeNull();
    expect(space("").text).toBeNull();
  });

  it("picks the most preached-from book for a shared short form, the rest listed", () => {
    const jo = suggestBooks("jo", shape).map(name);
    expect(jo[0]).toBe("John");
    expect(jo).toEqual(expect.arrayContaining(["Job", "Joel", "Jonah"]));
    expect(space("jo").text).toBe("John ");
    // The second suggestion, chosen with the arrow keys.
    expect(space("jo", jo.indexOf("Job")).text).toBe("Job ");
  });

  it("lets a standard abbreviation win", () => {
    expect(suggestBooks("jb", shape).map(name)[0]).toBe("Job");
    expect(suggestBooks("jn", shape).map(name)[0]).toBe("John");
    expect(suggestBooks("php", shape).map(name)[0]).toBe("Philippians");
  });

  it("lists numbered books after the rest when no number is typed", () => {
    const j = suggestBooks("joh", shape).map(name);
    expect(j[0]).toBe("John");
    expect(j).toContain("1 John");
  });

  it("only offers books this Bible has", () => {
    expect(suggestBooks("tob", shape)).toEqual([]);
  });

  it("knows when the box is still on the book", () => {
    expect(typingBook("1 co")).toBe(true);
    expect(typingBook("Psalm 23")).toBe(false);
    expect(typingBook("")).toBe(false);
  });

  it("leaves text Enter still understands at every step", () => {
    expect(parseSearch("Psalm 23:", shape)).toMatchObject({ book: 18, chapter: 23 });
    expect(parseSearch("Psalm 23:1-", shape)).toMatchObject({ book: 18, chapter: 23, verseStart: 1 });
    expect(parseSearch("Psalm 23:1-4", shape)).toMatchObject({ book: 18, chapter: 23, verseStart: 1, verseEnd: 4 });
    expect(parseSearch("Jude 1:", shape)).toMatchObject({ chapter: 1 });
  });
});

describe("exactRef", () => {
  const read = (t: string) => {
    const r = exactRef(t, KJV_SHAPE);
    return r === null ? null : "note" in r ? r.note : formatRef(r.ref);
  };
  it("reads a reference exactly as typed", () => {
    expect(read("Romans 8:28")).toBe("Romans 8:28");
    expect(read("rom 8 28")).toBe("Romans 8:28");
    expect(read("Psalm 23")).toBe("Psalm 23");
    expect(read("1 Cor 13:4-7")).toBe("1 Corinthians 13:4-7");
    expect(read("Jude 3")).toBe("Jude 1:3");
  });
  it("says why a reference doesn't exist, rather than guessing one", () => {
    expect(read("Romans 17:2")).toBe("Romans has 16 chapters.");
    expect(read("Romans 8:40")).toBe("Romans 8 has 39 verses.");
  });
  it("leaves words of a verse alone", () => {
    expect(read("the lord is my shep")).toBeNull();
    expect(read("Revelation lord is my shep")).toBeNull();
  });
});
