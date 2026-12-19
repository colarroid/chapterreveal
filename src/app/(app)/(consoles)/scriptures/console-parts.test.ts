import { describe, expect, it } from "vitest";
import { isFaint, shownPoints, type SermonPoint } from "./console-parts";

describe("rows folded away: what the AI turned down or wasn't sure of", () => {
  const list: SermonPoint[] = [
    { label: "Sermon title", title: "The temple of God", sermonTitle: {} },
    { label: "Point 1", title: "Our conversation" },
    { label: "Point 2", title: "Number one, my door was locked", untitled: "AI said it was the testimonies, not the sermon", faint: true },
    { label: "Point 3", title: "Our thought patterns", faint: true, byHand: true },
  ];
  it("folds away a faint row, not one the operator edited", () => {
    expect(list.map(isFaint)).toEqual([false, false, true, false]);
  });
  it("leaves faint rows and the title out of Show all", () => {
    expect(shownPoints(list).map((p) => p.label)).toEqual(["Point 1", "Point 3"]);
  });
});
