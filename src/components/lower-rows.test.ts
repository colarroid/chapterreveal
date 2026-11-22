import { describe, expect, it } from "vitest";
import { lowerRows } from "./slide-view";

describe("a song in the lower third", () => {
  it("keeps one or two lines as they are", () => {
    expect(lowerRows(["a"])).toEqual(["a"]);
    expect(lowerRows(["a", "b"])).toEqual(["a", "b"]);
  });
  it("joins four lines into two rows: 1 and 2, 3 and 4", () => {
    expect(lowerRows(["Amazing grace", "how sweet the sound", "That saved a wretch", "like me"])).toEqual(["Amazing grace how sweet the sound", "That saved a wretch like me"]);
  });
  it("puts an odd line on the first row", () => {
    expect(lowerRows(["a", "b", "c"])).toEqual(["a b", "c"]);
    expect(lowerRows(["a", "b", "c", "d", "e"])).toEqual(["a b c", "d e"]);
  });
});
