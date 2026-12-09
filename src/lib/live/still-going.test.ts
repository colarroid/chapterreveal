import { describe, expect, it } from "vitest";
import { MAX_CHARS, readAnswer, stretchOf } from "./still-going";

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
