import { describe, expect, it } from "vitest";
import { newShape, newText, pageSteps, paragraphStep, parseCanvas, shownAt, type CanvasDoc } from "./canvas";

const page = (layers: CanvasDoc["layers"]): CanvasDoc => ({ v: 1, background: { color: "#ffffff", dim: 0 }, layers });

describe("layer builds", () => {
  const title = { ...newText({ id: "title", text: "Three things" }) };
  const list = { ...newText({ id: "list", text: "Faith\nHope\nLove" }), build: { effect: "fade" as const, step: 1, paragraphs: true } };
  const box = { ...newShape("rect"), id: "box", build: { effect: "fly" as const, step: 4, from: "left" as const }, leave: 5 };
  const doc = page([title, list, box]);

  it("counts the page's clicks: each line, then the box, then it going", () => {
    expect(pageSteps(doc)).toBe(5);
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

import { markWords, rebaseMarks, styledRuns } from "./canvas";

describe("styled words", () => {
  const text = "God is good";
  it("styles some words, and takes it off again", () => {
    const marks = markWords(text, undefined, 7, 11, { bold: true });
    expect(marks).toEqual([{ start: 7, end: 11, bold: true }]);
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

describe("an imported element built a paragraph at a time", () => {
  const html = (lines: number[]) => parseCanvas({ layers: [{ type: "html", html: "<div>x</div>", nw: 100, nh: 50, build: { effect: "fade", step: 2, paragraphs: true, lines } }] }, () => false).layers[0];
  it("brings each paragraph in on its own click, counted from the first", () => {
    const l = html([0, 1, -1]);
    expect(l.build?.lines).toEqual([0, 1, -1]);
    expect([0, 1, 2].map((i) => paragraphStep(l, i))).toEqual([2, 3, 0]);
    // A paragraph there from the start: the layer is on screen from the start.
    expect(shownAt(l, 0)).toBe(true);
    expect(pageSteps({ v: 1, background: { color: "#000000", dim: 0 }, layers: [l] })).toBe(3);
  });
  it("is hidden until its first paragraph comes in, and drops lines it can't read", () => {
    expect(shownAt(html([0, 1]), 1)).toBe(false);
    expect(shownAt(html([0, 1]), 2)).toBe(true);
    expect(html([0, 1.5]).build?.lines).toBeUndefined();
  });
});

import { motionsOf } from "./pptx";

describe("what moves by itself on an imported slide", () => {
  // A slide's timing as PowerPoint writes it: a fade as it opens, a shape turning for good, one gliding there and back.
  const slide = `<p:sld><p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" nodeType="tmRoot"><p:childTnLst><p:seq><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>
    <p:par><p:cTn id="3" fill="hold"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="4" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>
      <p:par><p:cTn id="5" presetID="42" presetClass="path" presetSubtype="0" repeatCount="indefinite" autoRev="1" fill="hold" nodeType="withEffect"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:animMotion origin="layout" path="M 0 0 L 0.5 0.25 " pathEditMode="relative"><p:cBhvr><p:cTn id="6" dur="2500" fill="hold"/><p:tgtEl><p:spTgt spid="94"/></p:tgtEl></p:cBhvr></p:animMotion></p:childTnLst></p:cTn></p:par>
      <p:par><p:cTn id="9" presetID="10" presetClass="entr" presetSubtype="0" fill="hold" nodeType="withEffect"><p:stCondLst><p:cond delay="300"/></p:stCondLst><p:childTnLst><p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="11" dur="500"/><p:tgtEl><p:spTgt spid="82"/></p:tgtEl></p:cBhvr></p:animEffect></p:childTnLst></p:cTn></p:par>
      <p:par><p:cTn id="12" presetID="8" presetClass="emph" presetSubtype="0" repeatCount="indefinite" fill="hold" nodeType="withEffect"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:animRot by="-21600000"><p:cBhvr><p:cTn id="13" dur="40000" fill="hold"/><p:tgtEl><p:spTgt spid="84"/></p:tgtEl></p:cBhvr></p:animRot></p:childTnLst></p:cTn></p:par>
    </p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>
    <p:par><p:cTn id="20" fill="hold"><p:childTnLst><p:par><p:cTn id="21" presetID="10" presetClass="entr" nodeType="clickEffect"><p:childTnLst><p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="22" dur="500"/><p:tgtEl><p:spTgt spid="99"/></p:tgtEl></p:cBhvr></p:animEffect></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>
  </p:childTnLst></p:cTn></p:seq></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing></p:sld>`;

  it("reads a fade as the slide opens, a turn for good and a glide there and back; a click's effect isn't one", () => {
    const m = motionsOf(slide);
    expect(m.get("82")).toEqual({ intro: { effect: "fade", delay: 300, ms: 500 } });
    expect(m.get("84")).toEqual({ loop: { spin: { seconds: 40, dir: -1 } } });
    expect(m.get("94")).toEqual({ loop: { glide: { dx: 960, dy: 270, seconds: 2.5, back: true } } });
    expect(m.has("99")).toBe(false);
  });

  it("keeps them through what every screen reads, within limits", () => {
    const doc = parseCanvas({
      v: 1,
      background: { color: "#000000", dim: 0 },
      layers: [
        { ...newShape("rect"), id: "a", intro: { effect: "fade", delay: 300, ms: 500 }, loop: { spin: { seconds: 40, dir: -1 } } },
        { ...newShape("rect"), id: "b", loop: { spin: { seconds: 0.01, dir: 1 }, glide: { dx: 99999, dy: 0, seconds: 3, back: true } } },
        { ...newShape("rect"), id: "c", loop: { spin: "fast" } },
      ],
    }, () => true);
    expect(doc.layers[0].intro).toEqual({ effect: "fade", delay: 300, ms: 500 });
    expect(doc.layers[0].loop).toEqual({ spin: { seconds: 40, dir: -1 } });
    // At most a turn a second, and a glide within twice the page.
    expect(doc.layers[1].loop).toEqual({ spin: { seconds: 1, dir: 1 }, glide: { dx: 3840, dy: 0, seconds: 3, back: true } });
    expect(doc.layers[2].loop).toBeUndefined();
  });
});
