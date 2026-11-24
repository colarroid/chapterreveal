import { readFileSync } from "node:fs";
import path from "node:path";
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { editablePptx, MEDIA, nearestFont, PAGE_PICTURE, sameFont, WORD_COLOURS } from "./pptx-editable";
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

  it("writes the file: the slides without their words or layers, then their words alone on black, on white, and by box", () => {
    const zip = unzipSync(deck.bytes);
    const pres = strFromU8(zip["ppt/presentation.xml"]);
    const rels = strFromU8(zip["ppt/_rels/presentation.xml.rels"]);
    const list = pres.match(/<p:sldIdLst>[\s\S]*<\/p:sldIdLst>/)![0];
    const slides = [...list.matchAll(/r:id="(rId\d+)"/g)].map((m) => strFromU8(zip[`ppt/${rels.match(new RegExp(`Id="${m[1]}"[^>]*Target="([^"]+)"`))![1]}`]));
    expect(slides).toHaveLength(12);
    const [pages, dark, light, byBox] = [slides.slice(0, 3).join(""), slides.slice(3, 6).join(""), slides.slice(6, 9).join(""), slides.slice(9).join("")];
    // The pages: no words, and not the picture or band (layers now).
    expect(pages).not.toContain("Welcome Home");
    expect(pages.match(/<p:pic\b/g)).toBeNull();
    expect(pages).not.toContain("1ED760");
    // The words alone: the title's there, nothing else is, on black and on white.
    expect(dark).toContain("Welcome Home");
    expect(dark.match(/<p:pic\b/g)).toBeNull();
    expect(dark).toContain('<a:srgbClr val="000000"/>');
    expect(light).toContain('<a:srgbClr val="FFFFFF"/>');
    expect(dark).toContain('showMasterSp="0"');
    // By box: each text box's words in its own colour.
    expect(byBox).toContain(`<a:srgbClr val="${WORD_COLOURS[0]}"/>`);
    expect(byBox).toContain(`<a:srgbClr val="${WORD_COLOURS[1]}"/>`);
  });

  it("gives each fixed text box its words as designed, and leaves a line-by-line list as text", () => {
    const [title] = texts(deck.slides[0].doc.layers);
    expect(title.picture?.src).toBe("words:0");
    expect(title.picture?.same).toBeUndefined();
    const [, list] = texts(deck.slides[1].doc.layers);
    expect(list.picture).toBeUndefined();
    // The band and the picture: layers of their own.
    expect(deck.slides[1].doc.layers.map((l) => l.type)).toEqual(["text", "text", "shape", "image"]);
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

it("knows ReedArk's own fonts, and the nearest to others", () => {
  expect(sameFont("Montserrat SemiBold")).toBe("bold");
  expect(sameFont("Inter")).toBe("inter");
  expect(sameFont("Calibri")).toBeNull();
  expect(nearestFont("Georgia")).toBe("serif");
  expect(nearestFont("Calibri")).toBe("sans");
  expect(nearestFont("Bebas Neue")).toBe("tall");
  expect(nearestFont("Great Vibes")).toBe("elegant");
});
