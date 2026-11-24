import { readFileSync } from "node:fs";
import path from "node:path";
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { editablePptx, MEDIA, nearestFont, PAGE_PICTURE } from "./pptx-editable";
import type { ImageLayer, Layer, ShapeLayer, TextLayer } from "./canvas";

// fixtures/editable.pptx (16:9): a dark title slide (white 60 pt bold title,
// gold subtitle); "This week", three bullets shown a line per click, a red
// picture flying in from the left on click 4, and a green band; a right-
// aligned italic Georgia quote. fixtures/builds.pptx (4:3): see pptx.test.ts.
// Each was rebuilt from these pages and checked against the original by eye.
const read = (name: string) => editablePptx(new Uint8Array(readFileSync(path.join(__dirname, `fixtures/${name}.pptx`))));
const texts = (layers: Layer[]) => layers.filter((l): l is TextLayer => l.type === "text");

describe("editablePptx", () => {
  const deck = read("editable");

  it("makes the words layers, with their look", () => {
    expect(deck.slides).toHaveLength(3);
    const [title, sub] = texts(deck.slides[0].doc.layers);
    expect(title).toMatchObject({ text: "Welcome Home", size: 120, color: "#ffffff", weight: 700, align: "center", valign: "middle" });
    expect(sub).toMatchObject({ text: "Sunday Service · 9 AM", color: "#e8b94a" });
    const quote = texts(deck.slides[2].doc.layers)[0];
    expect(quote).toMatchObject({ align: "right", italic: true, font: "serif" });
  });

  it("puts the slide's picture under them (the page's background on a 16:9 slide)", () => {
    expect(deck.slides[0].doc.background.image).toBe(PAGE_PICTURE);
  });

  it("keeps the animations: bullets a line per click, the picture flying in after", () => {
    const [, list] = texts(deck.slides[1].doc.layers);
    expect(list.text).toBe("• Prayer meeting, Wednesday\n• Youth night, Friday\n• Choir rehearsal, Saturday");
    expect(list.build).toEqual({ effect: "fade", step: 1, paragraphs: true });
    const pic = deck.slides[1].doc.layers.find((l): l is ImageLayer => l.type === "image")!;
    expect(pic.src).toBe(`${MEDIA}ppt/media/image1.png`);
    expect(pic.build).toEqual({ effect: "fly", step: 4, from: "left" });
    expect(deck.media["ppt/media/image1.png"]?.length).toBeGreaterThan(100);
  });

  it("writes the file for the pictures without the words, or the picture that moves", () => {
    const zip = unzipSync(deck.bytes);
    const all = Object.keys(zip).filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k)).map((k) => strFromU8(zip[k])).join("");
    expect(all).not.toContain("Welcome Home");
    expect(all).not.toContain("Prayer meeting");
    // The band stays in the picture; the red picture that moves doesn't.
    expect(all.match(/<p:pic\b/g)).toBeNull();
    expect(all).toContain("1ED760");
  });

  it("fits a 4:3 slide in the middle, its picture as a locked layer, with notes and transitions", () => {
    const old = read("builds");
    expect(old.slides).toHaveLength(3);
    const [first] = old.slides;
    expect(first.doc.background.image).toBeUndefined();
    expect(first.doc.layers[0]).toMatchObject({ src: PAGE_PICTURE, x: 240, y: 0, w: 1440, h: 1080, locked: true });
    expect(first.notes).toBe("Greet everyone.\nMention the new members.");
    expect(first.doc.transition).toEqual({ effect: "fade", speed: "slow" });
    // A drawn box that comes in: its shape and words come in together, white and centred as in PowerPoint.
    const giving = old.slides[2].doc.layers;
    const box = giving.find((l): l is ShapeLayer => l.type === "shape" && !!l.build)!;
    const words = texts(giving).find((t) => t.text === "NEW BOX")!;
    expect(box.build).toEqual({ effect: "appear", step: 1 });
    expect(words).toMatchObject({ color: "#ffffff", align: "center", build: { effect: "appear", step: 1 } });
    expect(texts(giving).find((t) => t.text === "OLD BOX")?.leave).toBe(2);
  });
});

it("finds the nearest of ReedArk's faces", () => {
  expect(nearestFont("Georgia")).toBe("serif");
  expect(nearestFont("Calibri")).toBe("sans");
  expect(nearestFont("Bebas Neue")).toBe("tall");
  expect(nearestFont("Great Vibes")).toBe("elegant");
});
