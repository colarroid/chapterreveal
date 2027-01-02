import { describe, expect, it } from "vitest";
import { cuesIn, verseMeant } from "./spoken-commands";

// Sons of God is Zion, 2026-12-27: the preacher called each next verse by its number and the operator put it up by hand, seventeen times.
describe("a verse number said in passing", () => {
  it("is heard with 'the', asked for, read out, or after a comma", () => {
    expect(cuesIn("The seventeen.")).toEqual([{ verse: 17, how: "next" }]);
    expect(cuesIn("Go to twenty now. Twenty.")).toEqual([{ verse: 20, how: "ask" }, { verse: 20 }]);
    expect(cuesIn("Now, show me nine.")).toEqual([{ verse: 9, how: "ask" }]);
    expect(cuesIn("Twenty one says, going on from there")).toEqual([{ verse: 21, how: "says" }]);
    expect(cuesIn("And consume them even as early as thee, fifty five.")).toEqual([{ verse: 55, how: "next" }]);
    expect(cuesIn("oration unto them, twenty two")).toEqual([{ verse: 22, how: "next" }]);
  });

  it("is not a year, a reference's own number, or talk", () => {
    for (const s of ["Twenty twenty three.", "In Luke chapter three, twenty two", "Go to Luke twenty two.", "Show me two people.", "Go to church.", "We were twenty two there.", "He says, come.", "It says twenty two"]) expect(cuesIn(s), s).toEqual([]);
  });

  const up = { verse: 53, last: 53, verses: 62 };
  const now = { quietMs: 20_000, read: true };
  it("goes on to the verse after the one up", () => {
    expect(verseMeant({ verse: 54 }, up, now)).toBe(54);
    expect(verseMeant({ verse: 54, how: "next" }, up, now)).toBe(54);
    expect(verseMeant({ verse: 56 }, up, now)).toBeNull();
    expect(verseMeant({ verse: 53 }, up, now)).toBeNull();
    // Long after: it's about something else.
    expect(verseMeant({ verse: 54 }, up, { quietMs: 5 * 60_000, read: true })).toBeNull();
  });
  it("goes to any verse of the chapter when asked for", () => {
    expect(verseMeant({ verse: 20, how: "ask" }, { verse: 17, last: 17, verses: 31 }, { quietMs: 9 * 60_000, read: false })).toBe(20);
    expect(verseMeant({ verse: 40, how: "ask" }, { verse: 17, last: 17, verses: 31 }, now)).toBeNull();
    expect(verseMeant({ verse: 21, how: "says" }, { verse: 18, last: 18, verses: 25 }, now)).toBe(21);
  });
  it("leaves small numbers, used to count, unless the passage is being read", () => {
    expect(verseMeant({ verse: 5 }, { verse: 4, last: 4, verses: 16 }, { quietMs: 1000, read: false })).toBeNull();
    expect(verseMeant({ verse: 5 }, { verse: 4, last: 4, verses: 16 }, now)).toBe(5);
    expect(verseMeant({ verse: 2 }, { verse: 1, last: 1, verses: 16 }, now)).toBeNull();
    expect(verseMeant({ verse: 2, how: "ask" }, { verse: 7, last: 7, verses: 16 }, now)).toBeNull();
    // "Okay, let's jump to three", verse 2 being read.
    expect(verseMeant({ verse: 3, how: "ask" }, { verse: 2, last: 2, verses: 23 }, { quietMs: 0, read: true })).toBe(3);
    expect(verseMeant({ verse: 3, how: "ask" }, { verse: 2, last: 2, verses: 23 }, { quietMs: 0, read: false })).toBeNull();
  });
});
