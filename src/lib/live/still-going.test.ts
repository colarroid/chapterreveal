import { describe, expect, it } from "vitest";
import { MAX_CHARS, NotServiceVerdict, readAnswer, stretchOf } from "./still-going";

describe("readAnswer", () => {
  it("only a plain no stops anything", () => {
    expect(readAnswer({ service: false, why: "people chatting" })).toEqual({ going: false, why: "people chatting" });
    expect(readAnswer({ service: true })).toEqual({ going: true, why: "" });
    expect(readAnswer({ service: "no" }).going).toBe(true);
    expect(readAnswer(null).going).toBe(true);
    expect(readAnswer("not json").going).toBe(true);
  });
});

describe("stretchOf", () => {
  it("counts the words and keeps the latest lines that fit", () => {
    const lines = Array.from({ length: 2000 }, (_, i) => `line ${i} with some words in it`);
    const { text, words } = stretchOf(lines);
    expect(words).toBe(2000 * 7);
    expect(text.length).toBeLessThanOrEqual(MAX_CHARS);
    expect(text.endsWith("line 1999 with some words in it")).toBe(true);
    expect(text.startsWith("line ")).toBe(true);
  });
  it("nothing said is no words", () => {
    expect(stretchOf(["", "  "])).toEqual({ text: "", words: 0 });
  });
});

describe("NotServiceVerdict", () => {
  it("a no holds until enough of a service is heard again", () => {
    const v = new NotServiceVerdict();
    expect(v.notService).toBe(false);
    v.answer(false, "people chatting");
    expect(v.notService).toBe(true);
    expect(v.why).toBe("people chatting");
    // Talk that names nothing of a service keeps it.
    v.line("Did you park by the gate?");
    v.line("The car is outside.");
    expect(v.notService).toBe(true);
    // City of Christ Arepo, 2026-12-13: the closing prayer and announcements.
    v.line("In the name of Jesus. Father, we thank you.");
    v.line("For in Jesus name, we have prayed.");
    expect(v.notService).toBe(true);
    v.line("Praise the name of the Lord.");
    expect(v.notService).toBe(false);
    expect(v.why).toBe("");
  });
  it("a yes, or the operator, clears it at once", () => {
    const v = new NotServiceVerdict();
    v.answer(false, "a television");
    v.answer(true);
    expect(v.notService).toBe(false);
    v.answer(false);
    v.clear();
    expect(v.notService).toBe(false);
  });
});
