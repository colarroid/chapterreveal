import { describe, expect, it } from "vitest";
import { compactNumbers, saveGroups } from "./pptx-import";

describe("compactNumbers", () => {
  it("writes a drawing's numbers to two places, inside its tags only", () => {
    const html = `<svg viewBox="0 0 26.666666666666668 26.666666666666668"><path d="M3.5346666666666664,10.197333333333333 L10.2,3"></path></svg><span>pi is 3.14159</span>`;
    expect(compactNumbers(html)).toBe(`<svg viewBox="0 0 26.67 26.67"><path d="M3.53,10.2 L10.2,3"></path></svg><span>pi is 3.14159</span>`);
  });
});

describe("saveGroups", () => {
  it("eight at a time, and no group over 3 MB", () => {
    const small = Array.from({ length: 20 }, (_, i) => ({ i }));
    expect(saveGroups(small).map((g) => g.length)).toEqual([8, 8, 4]);
    const big = Array.from({ length: 5 }, () => ({ html: "x".repeat(900_000) }));
    expect(saveGroups(big).map((g) => g.length)).toEqual([3, 2]);
  });
  it("a page bigger than a group goes alone", () => {
    expect(saveGroups([{ a: "x".repeat(3_500_000) }, { b: 1 }]).map((g) => g.length)).toEqual([1, 1]);
  });
});
