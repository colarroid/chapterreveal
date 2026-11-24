import { describe, expect, it } from "vitest";
import { newShape, newText, nextStep, pageSteps, paragraphStep, parseCanvas, shownAt, type CanvasDoc } from "./canvas";

const page = (layers: CanvasDoc["layers"]): CanvasDoc => ({ v: 1, background: { color: "#ffffff", dim: 0 }, layers });

describe("layer builds", () => {
  const title = { ...newText({ id: "title", text: "Three things" }) };
  const list = { ...newText({ id: "list", text: "Faith\nHope\nLove" }), build: { effect: "fade" as const, step: 1, paragraphs: true } };
  const box = { ...newShape("rect"), id: "box", build: { effect: "fly" as const, step: 4, from: "left" as const }, leave: 5 };
  const doc = page([title, list, box]);

  it("counts the page's clicks: each line, then the box, then it going", () => {
    expect(pageSteps(doc)).toBe(5);
    expect(nextStep(doc)).toBe(6);
    expect(pageSteps(page([title]))).toBe(0);
  });

  it("shows each layer from its click, and not after it leaves", () => {
    expect(shownAt(title, 0)).toBe(true);
    expect(shownAt(list, 0)).toBe(false);
    expect(shownAt(list, 1)).toBe(true);
    expect(shownAt(box, 3)).toBe(false);
    expect(shownAt(box, 4)).toBe(true);
    expect(shownAt(box, 5)).toBe(false);
  });

  it("brings a text in a line per click", () => {
    expect([0, 1, 2].map((i) => paragraphStep(list, i))).toEqual([1, 2, 3]);
    expect(paragraphStep(title, 0)).toBe(0);
  });

  it("keeps only what a build may be, from anywhere", () => {
    const read = parseCanvas(
      page([
        { ...title, build: { effect: "explode", step: 2 } },
        { ...list, build: { effect: "fly", step: 999 } },
        { ...box, build: { effect: "fly", step: 3, from: "sideways" }, leave: -1 },
      ] as never),
      () => true,
    );
    expect(read.layers[0].build).toEqual({ effect: "fade", step: 2 });
    expect(read.layers[1].build).toBeUndefined();
    expect(read.layers[2].build).toEqual({ effect: "fly", step: 3, from: "bottom" });
    expect(read.layers[2].leave).toBeUndefined();
  });
});
