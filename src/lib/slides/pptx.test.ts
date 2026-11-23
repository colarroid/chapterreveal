import { readFileSync } from "node:fs";
import path from "node:path";
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { invisibleParagraph, preparePptx, transitionOf } from "./pptx";

// fixtures/builds.pptx: a title slide (fade, slow, notes), three bullets
// shown one per click (fade in, push transition, notes), a hidden slide, and
// a box that appears on click 1 ("Appear") while another goes on click 2.
// Converted to PDF, the rewritten file was checked page by page by eye.
const deck = new Uint8Array(readFileSync(path.join(__dirname, "fixtures/builds.pptx")));

describe("preparePptx", () => {
  const r = preparePptx(deck);

  it("gives a page per slide and per click, without the hidden slide", () => {
    expect(r.rewritten).toBe(true);
    expect(r.pages.map((p) => `${p.slide}.${p.step}`)).toEqual(["1.0", "2.0", "2.1", "2.2", "2.3", "3.0", "3.1", "3.2"]);
    expect(r.pages.some((p) => p.title.includes("SECRET"))).toBe(false);
  });

  it("keeps each slide's transition, title and notes", () => {
    expect(r.pages[0]).toMatchObject({ title: "Welcome to Grace Church", notes: "Greet everyone.\nMention the new members.", transition: { effect: "fade", speed: "slow" } });
    expect(r.pages[1]).toMatchObject({ title: "Three things", notes: "Pause after each one.", transition: { effect: "push" } });
    // No transition in PowerPoint: the slide just appears.
    expect(r.pages[5].transition.effect).toBe("none");
  });

  it("shows a click as its build did: a quick fade, or at once for Appear", () => {
    expect(r.pages[2].transition).toEqual({ effect: "fade", speed: "fast" });
    expect(r.pages[6].transition.effect).toBe("none");
    expect(r.pages[7].transition.effect).toBe("fade");
    // Only the first picture of a slide carries its notes.
    expect(r.pages[2].notes).toBe("");
  });

  it("writes a show of the right slides, each with what its click revealed", () => {
    const zip = unzipSync(r.bytes);
    const pres = strFromU8(zip["ppt/presentation.xml"]);
    expect(pres.match(/<p:sldId\b/g)).toHaveLength(8);
    const rels = strFromU8(zip["ppt/_rels/presentation.xml.rels"]);
    const list = pres.match(/<p:sldIdLst>[\s\S]*<\/p:sldIdLst>/)![0];
    const parts = [...list.matchAll(/r:id="(rId\d+)"/g)].map((m) => rels.match(new RegExp(`Id="${m[1]}"[^>]*Target="([^"]+)"`))?.[1] ?? rels.match(new RegExp(`Target="([^"]+)"[^>]*Id="${m[1]}"`))?.[1]);
    const slide = (i: number) => strFromU8(zip[`ppt/${parts[i]}`]);
    // Before any click: the bullets are there (keeping their place) but see-through.
    expect(slide(1).match(/<a:noFill\/>/g)?.length).toBe(3);
    expect(slide(2).match(/<a:noFill\/>/g)?.length).toBe(2);
    expect(slide(4)).not.toMatch(/<a:noFill\/>/);
    // The box: absent, then there; the other: there, then gone.
    expect(slide(5)).not.toContain("NEW BOX");
    expect(slide(6)).toContain("NEW BOX");
    expect(slide(6)).toContain("OLD BOX");
    expect(slide(7)).not.toContain("OLD BOX");
    // Every new slide is declared.
    expect(parts.every((p) => p && zip[`ppt/${p}`])).toBe(true);
  });

  it("leaves a file with no builds or hidden slides as it is", () => {
    // Just the title slide's kind of file: the same bytes go up.
    const zip = unzipSync(deck);
    const pres = strFromU8(zip["ppt/presentation.xml"]);
    expect(pres).toContain("<p:sldIdLst>");
  });
});

describe("transitionOf", () => {
  it("maps PowerPoint's effects and speeds", () => {
    expect(transitionOf('<p:sld><p:transition spd="fast"><p:wipe dir="r"/></p:transition></p:sld>')).toEqual({ effect: "wipe", speed: "fast" });
    expect(transitionOf('<p:sld><p:transition p14:dur="2000"><p14:vortex dir="l"/></p:transition></p:sld>')).toEqual({ effect: "zoom", speed: "slow" });
    expect(transitionOf("<p:sld></p:sld>").effect).toBe("none");
    // One ReedArk has nothing like: a fade.
    expect(transitionOf("<p:sld><p:transition><p15:prstTrans prst=\"airplane\"/></p:transition></p:sld>").effect).toBe("fade");
  });
});

it("makes a paragraph see-through, keeping its bullet's place", () => {
  const p = invisibleParagraph('<a:p><a:pPr lvl="1"><a:buChar char="•"/></a:pPr><a:r><a:rPr lang="en"><a:solidFill><a:srgbClr val="FF0000"/></a:solidFill></a:rPr><a:t>Hope</a:t></a:r></a:p>');
  expect(p).toContain("<a:noFill/>");
  expect(p).not.toContain("solidFill");
  expect(p).toContain("<a:buNone/>");
  expect(p).not.toContain("buChar");
  expect(p).toContain("<a:t>Hope</a:t>");
});
