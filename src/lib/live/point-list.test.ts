import { describe, expect, it } from "vitest";
import { allPointsSlide, nextLabel } from "./point-list";

describe("nextLabel", () => {
  it("the next number in the sermon's own word", () => {
    expect(nextLabel([])).toBe("Point 1");
    expect(nextLabel([{ label: "Point 1", title: "a" }, { label: "Point 2", title: "b" }])).toBe("Point 3");
    expect(nextLabel([{ label: "Pillar 3", title: "a" }])).toBe("Pillar 4");
    // A run-through's last part.
    expect(nextLabel([{ label: "Points 1–3", title: "a / b / c", points: [{ label: "Point 1", title: "a" }, { label: "Point 2", title: "b" }, { label: "Point 3", title: "c" }] }])).toBe("Point 4");
    // Never one that's taken.
    expect(nextLabel([{ label: "Point 4", title: "a" }, { label: "Point 3", title: "b" }])).toBe("Point 5");
    expect(nextLabel([{ label: "Focus 1", title: "a" }])).toBe("Focus 2");
  });
});

describe("allPointsSlide", () => {
  it("every point in order, a run-through's each, with their verses", () => {
    const s = allPointsSlide([
      { label: "Point 1", title: "Be confident", scripture: "Philippians 2:3" },
      { label: "Points 2–3", title: "x / y", points: [{ label: "Point 2", title: "Humility" }, { label: "Point 3", title: "Obedience" }] },
    ]);
    expect(s.list).toBe(true);
    expect(s.point).toBe(true);
    expect(s.heading).toBe("Sermon points");
    expect(s.points).toEqual([{ label: "Point 1", text: "Be confident", scripture: "Philippians 2:3" }, { label: "Point 2", text: "Humility" }, { label: "Point 3", text: "Obedience" }]);
  });
  it("headed by the preacher's own word when it's one", () => {
    expect(allPointsSlide([{ label: "Pillar 1", title: "a" }, { label: "Pillar 2", title: "b" }]).heading).toBe("Pillars");
    expect(allPointsSlide([{ label: "Point 1", title: "a" }, { label: "Step 4", title: "b" }]).heading).toBe("Sermon points");
  });
});
