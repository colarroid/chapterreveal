import { describe, expect, it } from "vitest";
import { CANVAS_H, CANVAS_W, emptyCanvas, MAX_LAYERS, newCountdown, newImage, newShape, newText, titleAndText, type CanvasDoc, type Layer } from "./canvas";
import { copyLayers, forgetFiles, heldClip, heldFiles, isHeld, pasteLayers } from "./clipboard";
import { drawnBox, evenSnap, gapsOf, layersAt, placeNew } from "./placing";

const page = (...layers: Layer[]): CanvasDoc => ({ ...emptyCanvas(), layers });
const box = (id: string, x: number, y: number, w = 200, h = 100): Layer => ({ ...newShape("rect"), id, x, y, w, h });
const apart = (a: Layer, b: Layer) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;

describe("what's at a point", () => {
  it("lists every layer there, the top first, turned ones by their real shape", () => {
    const doc = page(box("under", 0, 0, 400, 400), box("over", 100, 100), { ...box("gone", 100, 100), hidden: true }, { ...box("turned", 1000, 500, 400, 20), rotation: 90 });
    expect(layersAt(doc, 150, 150).map((l) => l.id)).toEqual(["over", "under"]);
    expect(layersAt(doc, 1200, 650).map((l) => l.id)).toEqual(["turned"]);
    expect(layersAt(doc, 1050, 510)).toEqual([]);
    expect(drawnBox(doc.layers[3])).toMatchObject({ w: expect.closeTo(20), h: expect.closeTo(400) });
  });
});

describe("gaps", () => {
  it("measures to the nearest neighbour, or the page's edge", () => {
    const g = gapsOf({ x: 500, y: 100, w: 200, h: 100 }, [box("a", 100, 120), box("far", 0, 120, 50), box("b", 500, 400)]);
    expect(g.filter((x) => x.axis === "x").map((x) => x.to - x.from)).toEqual([200, CANVAS_W - 700]);
    expect(g.filter((x) => x.axis === "y").map((x) => x.to - x.from)).toEqual([100, 200]);
  });
  it("marks even ones, a neighbour's own gap among them", () => {
    const g = gapsOf({ x: 700, y: 100, w: 200, h: 100 }, [box("a", 100, 100), box("b", 400, 100)]);
    expect(g.filter((x) => x.axis === "x" && x.even).map((x) => [x.from, x.to])).toEqual([[600, 700], [300, 400]]);
  });
  it("settles midway, or as far as the next one is", () => {
    expect(evenSnap({ x: 508, y: 0, w: 200, h: 100 }, [box("a", 0, 0), box("b", 1000, 0)], "x")).toBe(500);
    expect(evenSnap({ x: 695, y: 0, w: 200, h: 100 }, [box("a", 100, 0), box("b", 400, 0)], "x")).toBe(700);
    expect(evenSnap({ x: 800, y: 0, w: 200, h: 100 }, [box("a", 100, 0), box("b", 400, 0)], "x")).toBeNull();
    expect(evenSnap({ x: 0, y: 212, w: 200, h: 100 }, [box("a", 0, 0), box("b", 0, 420)], "y")).toBe(210);
  });
});

describe("something new", () => {
  it("stays where it would go on an empty page, or over a picture filling the page", () => {
    const t = newText();
    expect(placeNew(page(), [t])[0]).toBe(t);
    expect(placeNew(page({ ...newImage("s", 16, 9), x: 0, y: 0, w: CANVAS_W, h: CANVAS_H }), [t])[0]).toBe(t);
  });
  it("lands clear of what's there, and on the page", () => {
    const words = titleAndText();
    const [timer] = placeNew(page(...words), [newCountdown()]);
    for (const w of words) expect(apart(timer, w)).toBe(true);
    expect(timer.y).toBeGreaterThanOrEqual(0);
    expect(timer.y + timer.h).toBeLessThanOrEqual(CANVAS_H);
    // Too big for what's left: smaller, its digits too.
    const [small] = placeNew(page(box("half", 0, 300, CANVAS_W, 300)), [newCountdown({ h: 500 })]);
    expect(small.h).toBeLessThan(500);
    expect(small).toMatchObject({ size: small.h * (300 / 500) });
  });
  it("on a full page, isn't hidden exactly over another", () => {
    const wall = Array.from({ length: 8 }, (_, i) => box(`w${i}`, (i % 4) * 480, i < 4 ? 0 : 540, 480, 540));
    const t = newText();
    expect(placeNew(page(...wall, { ...t, id: "t" }), [t])[0]).toMatchObject({ x: t.x + 40, y: t.y + 40 });
  });
});

describe("copy and paste", () => {
  const one = {}, two = {};
  const words = { ...newText({ text: "Welcome" }), id: "w", group: "g", locked: true, build: { effect: "fade" as const, step: 1 } } as Layer;
  const pic = { ...newImage("https://x/y.png", 10, 10, "church/pic"), id: "p", group: "g" };
  it("goes to another slide in the same place, after its clicks, as its own group", () => {
    const doc = page(words, pic);
    const clip = copyLayers(doc, ["w", "p"], one)!;
    expect(clip.words).toBe("Welcome");
    expect(isHeld("Welcome\r\n")).toBe(true);
    expect(isHeld("Something else")).toBe(false);
    const to = page({ ...newText({ text: "Hi", y: 0 }), id: "h", build: { effect: "fade", step: 2 } });
    const got = pasteLayers(to, clip, two)!;
    const [a, b] = got.doc.layers.slice(1);
    expect(a).toMatchObject({ x: words.x, y: words.y, text: "Welcome", build: { step: 3 } });
    expect(a).not.toHaveProperty("locked");
    expect(a.group).toBe(b.group);
    expect(a.group).not.toBe("g");
    expect(got.ids).toEqual([a.id, b.id]);
    expect(to.layers).toHaveLength(1);
  });
  it("on its own slide, a step off the original each time", () => {
    const doc = page(words);
    const clip = copyLayers(doc, ["w"], one)!;
    const first = pasteLayers(doc, clip, one)!;
    const second = pasteLayers(first.doc, clip, one)!;
    expect(second.doc.layers.map((l) => l.x - words.x)).toEqual([0, 40, 80]);
    expect(second.doc.layers[2].build).toEqual(words.build);
  });
  it("keeps its pictures from being deleted, until their slide is", () => {
    copyLayers(page(words, pic), ["p"], one);
    expect(heldFiles()).toEqual(["church/pic"]);
    forgetFiles(["church/other"]);
    expect(heldClip()).not.toBeNull();
    forgetFiles(["church/pic"]);
    expect(heldClip()).toBeNull();
  });
  it("brings the imported fonts it uses, and stops at the most a page holds", () => {
    const fonts = ["rdkf-aaaaaa", "rdkf-bbbbbb"].map((family) => ({ family, src: "s", weight: 400, style: "normal" as const }));
    const html = { ...box("h", 0, 0), type: "html", html: `<b style="font-family:rdkf-aaaaaa">x</b>`, words: true } as unknown as Layer;
    const clip = copyLayers({ ...page(html), fonts }, ["h"], one)!;
    expect(pasteLayers(page(), clip, two)!.doc.fonts).toEqual([fonts[0]]);
    expect(pasteLayers(page(...Array.from({ length: MAX_LAYERS }, (_, i) => box(`x${i}`, 0, 0))), clip, two)).toBeNull();
  });
});
