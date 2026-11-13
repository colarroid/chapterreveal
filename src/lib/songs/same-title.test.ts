import { describe, expect, it } from "vitest";
import { clashes } from "./same-title";

describe("clashes", () => {
  const lib = [
    { id: "1", title: "Thank You Lord", author: "Sinach" },
    { id: "2", title: "Yah", author: "" },
  ];
  it("asks for a change when the title is there and the artiste isn't different", () => {
    expect(clashes(lib, "thank you, Lord!", "").map((s) => s.id)).toEqual(["1"]);
    expect(clashes(lib, "Thank You Lord", "Sinach").map((s) => s.id)).toEqual(["1"]);
    expect(clashes(lib, "Yah", "Ada Ehi").map((s) => s.id)).toEqual(["2"]);
  });
  it("lets a different artiste's song with the same title in", () => {
    expect(clashes(lib, "Thank You Lord", "Don Moen")).toEqual([]);
    expect(clashes(lib, "Thank You Lord (Don Moen)", "")).toEqual([]);
  });
});
