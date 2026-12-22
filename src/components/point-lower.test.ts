import { describe, expect, it } from "vitest";
import { evenRows, lowerLabel, pointRows } from "./point-lower";

describe("a sermon point as a subtitle", () => {
  it("splits words evenly, never losing one", () => {
    expect(evenRows("Faith hears before it speaks", 1)).toEqual(["Faith hears before it speaks"]);
    expect(evenRows("Faith hears before it speaks", 2)).toEqual(["Faith hears", "before it speaks"]);
    const long = "You cannot walk in the fullness of what God has prepared while holding on to what He asked you to leave";
    for (const n of [1, 2, 3, 4]) {
      expect(evenRows(long, n).join(" ")).toBe(long);
      expect(evenRows(long, n).length).toBeLessThanOrEqual(n);
    }
    expect(evenRows("", 2)).toEqual([]);
  });
  it("keeps a short point on one line and breaks a long one", () => {
    expect(pointRows("Faith hears before it speaks", 79.2, 8.4, 3.6)).toHaveLength(1);
    expect(pointRows("You cannot walk in the fullness of what God has prepared while holding on to the past", 79.2, 8.4, 3.6).length).toBeGreaterThan(1);
  });
  it("names the title and its passages", () => {
    const line = [{ verse: 0, text: "x" }];
    expect(lowerLabel({ kind: "text", point: true, label: "Point 2", heading: "Point 2", lines: line, translation: "" })).toBe("Point 2");
    expect(lowerLabel({ kind: "text", point: true, label: "Sermon title", sermonTitle: {}, lines: line, translation: "" })).toBe("Sermon title");
    expect(lowerLabel({ kind: "text", point: true, label: "Sermon title", sermonTitle: { passage: "Romans 8:28", passages: ["Romans 8:28", "John 3:16"] }, lines: line, translation: "" })).toBe("Sermon title · Romans 8:28 · John 3:16");
  });
});
