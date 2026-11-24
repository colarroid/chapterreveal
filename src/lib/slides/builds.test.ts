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

import { allMarked, markWords, rebaseMarks, styledRuns } from "./canvas";

describe("styled words", () => {
  const text = "God is good";
  it("styles some words, and takes it off again", () => {
    const marks = markWords(text, undefined, 7, 11, { bold: true });
    expect(marks).toEqual([{ start: 7, end: 11, bold: true }]);
    expect(allMarked(text, marks, 7, 11, "bold")).toBe(true);
    expect(markWords(text, marks, 7, 11, { bold: undefined })).toBeUndefined();
    expect(styledRuns(text, marks).map((r) => r.text)).toEqual(["God is ", "good"]);
  });
  it("moves with the words as they change", () => {
    const marks = markWords(text, undefined, 7, 11, { color: "#ff0000" });
    // Typed before it: it moves along.
    expect(rebaseMarks(text, "Our God is good", marks)).toEqual([{ start: 11, end: 15, color: "#ff0000" }]);
    // Typed inside it: it grows.
    expect(rebaseMarks(text, "God is goood", marks)).toEqual([{ start: 7, end: 12, color: "#ff0000" }]);
    // Deleted: it goes.
    expect(rebaseMarks(text, "God is ", marks)).toBeUndefined();
  });
});

import { seeThroughPixels } from "./matte";

describe("seeThroughPixels", () => {
  const px = (...v: number[]) => new Uint8ClampedArray(v);
  it("keeps solid words, clears the background, and softens the edges", () => {
    // Solid gold; empty; a half-covered white edge.
    const black = px(232, 185, 74, 255, 0, 0, 0, 255, 128, 128, 128, 255);
    const white = px(232, 185, 74, 255, 255, 255, 255, 255, 255, 255, 255, 255);
    expect([...seeThroughPixels(black, white)]).toEqual([232, 185, 74, 255, 0, 0, 0, 0, 255, 255, 255, 128]);
  });
});

import { wordPictures } from "./word-pictures";
import { WORD_COLOURS } from "./pptx-editable";

describe("wordPictures", () => {
  // A 6 × 1 strip: box 0's word at x 1, its shadow at x 2 (no colour of its own), box 1's word at x 4.
  const page = (px: number[][]) => ({ width: 6, height: 1, data: new Uint8ClampedArray(px.flat()) });
  const white = [255, 255, 255, 255];
  const black = [0, 0, 0, 255];
  const red = [200, 0, 0, 255];
  const grey = [60, 60, 60, 255];
  const c = (hex: string) => [...[0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)), 255];
  const onBlack = page([black, red, black, black, red, black]);
  // The shadow darkens white but not black: it's see-through.
  const onWhite = page([white, red, grey, white, red, white]);
  const byBox = page([white, c(WORD_COLOURS[0]), white, white, c(WORD_COLOURS[1]), white]);
  const pics = wordPictures(onBlack, onWhite, byBox, WORD_COLOURS, [0, 1]);

  it("gives each box only its own words, the shadow with the nearest", () => {
    const [a, b] = pics;
    expect(a).toMatchObject({ key: 0, x: 0, w: 4 });
    expect(b).toMatchObject({ key: 1, x: 3, w: 3 });
    // Box 0: its word solid red, its shadow partly see-through black; box 1's word isn't in it.
    expect([...a.data.slice(4, 8)]).toEqual([200, 0, 0, 255]);
    expect(a.data[11]).toBeGreaterThan(0);
    expect(a.data[11]).toBeLessThan(255);
    expect([...b.data.slice(4, 8)]).toEqual([200, 0, 0, 255]);
  });
});
