import { describe, expect, it } from "vitest";
import { cleanFx, startsHidden, type Fx } from "./fx";
import { formula, fxOf, mediaOf, pathPoints } from "./pptx-fx";

/** A slide's timing as PowerPoint writes it: `groups` are the main sequence's (each a click, or what plays as the slide opens). */
const slide = (...groups: string[]) =>
  `<p:sld><p:cSld/><p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" nodeType="tmRoot"><p:childTnLst><p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>${groups.join("")}</p:childTnLst></p:cTn></p:seq></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing></p:sld>`;
/** A click's (or the opening's) group: its effects, each with its own wait. */
const group = (effects: string, onClick = true) =>
  `<p:par><p:cTn fill="hold"><p:stCondLst><p:cond delay="${onClick ? "indefinite" : "0"}"/></p:stCondLst><p:childTnLst><p:par><p:cTn fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>${effects}</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>`;
const effect = (cls: string, node: string, body: string, extra = "", delay = 0) =>
  `<p:par><p:cTn presetID="1" presetClass="${cls}" presetSubtype="0" fill="hold" nodeType="${node}"${extra}><p:stCondLst><p:cond delay="${delay}"/></p:stCondLst><p:childTnLst>${body}</p:childTnLst></p:cTn></p:par>`;
const target = (spid: string, p?: number) => `<p:tgtEl><p:spTgt spid="${spid}">${p === undefined ? "" : `<p:txEl><p:pRg st="${p}" end="${p}"/></p:txEl>`}</p:spTgt></p:tgtEl>`;
const set = (spid: string, v: string, delay = 0, p?: number) =>
  `<p:set><p:cBhvr><p:cTn dur="1" fill="hold"><p:stCondLst><p:cond delay="${delay}"/></p:stCondLst></p:cTn>${target(spid, p)}<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="${v}"/></p:to></p:set>`;
const anim = (spid: string, attr: string, vals: [number, string][], dur = 500) =>
  `<p:anim calcmode="lin" valueType="num"><p:cBhvr><p:cTn dur="${dur}" fill="hold"/>${target(spid)}<p:attrNameLst><p:attrName>${attr}</p:attrName></p:attrNameLst></p:cBhvr><p:tavLst>${vals.map(([tm, v]) => `<p:tav tm="${tm}"><p:val><p:strVal val="${v}"/></p:val></p:tav>`).join("")}</p:tavLst></p:anim>`;
const fade = (spid: string, dir = "in", dur = 500) => `<p:animEffect transition="${dir}" filter="fade"><p:cBhvr><p:cTn dur="${dur}"/>${target(spid)}</p:cBhvr></p:animEffect>`;

// The shape: a box from 10% to 60% across, 40% to 60% down.
const box = { x: 0.1, y: 0.4, w: 0.5, h: 0.2 };
const read = (xml: string) => fxOf(xml, () => box).get("5") ?? [];

describe("PowerPoint's animations, by their building blocks", () => {
  it("Fly In from the bottom, on the first click: shown, then up from below the slide (its formula worked out)", () => {
    const fx = read(slide(group(effect("entr", "clickEffect", set("5", "visible") + anim("5", "ppt_x", [[0, "#ppt_x"], [100000, "#ppt_x"]]) + anim("5", "ppt_y", [[0, "1+#ppt_h/2"], [100000, "#ppt_y"]])))));
    expect(fx.map((e) => e.click)).toEqual([1, 1, 1]);
    expect(fx[0].frames[0].show).toBe(1);
    // Its centre at 50% down; it starts at 110% (below the slide): 60% of the page's height lower, and ends where it is.
    expect(fx[2].frames[0].y).toBeCloseTo(0.6 * 1080);
    expect(fx[2].frames[1].y).toBeCloseTo(0);
    expect(startsHidden(fx)).toBe(true);
  });

  it("an exit: shown from the start, gone at its end (not before)", () => {
    const fx = read(slide(group(effect("exit", "clickEffect", fade("5", "out") + set("5", "hidden", 499)))));
    expect(fx[0].frames).toEqual([{ t: 0, o: 1 }, { t: 1, o: 0 }]);
    expect(fx[1]).toMatchObject({ at: 499, frames: [{ t: 0, show: 0 }, { t: 1, show: 0 }] });
    expect(startsHidden(fx)).toBe(false);
  });

  it("with and after previous: as the slide opens, and after a wait; the click after is click 1", () => {
    const opening = group(effect("entr", "withEffect", set("5", "visible") + fade("5")) + effect("emph", "afterEffect", `<p:animRot by="21600000"><p:cBhvr><p:cTn dur="2000" fill="hold"/>${target("5")}</p:cBhvr></p:animRot>`, "", 500), false);
    const fx = read(slide(opening, group(effect("exit", "clickEffect", set("5", "hidden")))));
    expect(fx.map((e) => [e.click, e.at])).toEqual([
      [0, 0],
      [0, 0],
      [0, 500],
      [1, 0],
    ]);
    expect(fx[2].frames).toEqual([{ t: 0, r: 0 }, { t: 1, r: 360 }]);
  });

  it("an effect repeated until the next slide, there and back: all its behaviours together, over its whole length", () => {
    const pulse = effect("emph", "withEffect", `<p:animScale><p:cBhvr><p:cTn dur="250" fill="hold"/>${target("5")}</p:cBhvr><p:by x="110000" y="110000"/></p:animScale>`, ' repeatCount="indefinite" autoRev="1"');
    const [e] = read(slide(group(pulse, false)));
    expect(e).toMatchObject({ click: 0, dur: 250, repeat: 0, back: true });
    expect(e.frames).toEqual([{ t: 0, sx: 1, sy: 1 }, { t: 1, sx: 1.1, sy: 1.1 }]);
  });

  it("a repeating exit: its hide at the end of each round doesn't hide it before then", () => {
    const exit = effect("exit", "withEffect", fade("5", "out", 3000) + set("5", "hidden", 2999), ' repeatCount="indefinite"');
    const hide = read(slide(group(exit, false))).find((e) => e.frames.some((f) => f.show !== undefined))!;
    expect(hide.frames[0].t).toBeGreaterThan(0.99);
  });

  it("a paragraph at a time: each its own click", () => {
    const fx = read(slide(group(effect("entr", "clickEffect", set("5", "visible", 0, 0))), group(effect("entr", "clickEffect", set("5", "visible", 0, 1)))));
    expect(fx.map((e) => [e.click, e.p])).toEqual([
      [1, [0, 0]],
      [2, [1, 1]],
    ]);
    expect(startsHidden(fx, [1, 1])).toBe(true);
  });

  it("a curved path, a wipe, a colour change; media and an unknown filter don't break it", () => {
    const path = `<p:animMotion origin="layout" path="M 0 0 C 0.1 -0.2 0.3 -0.2 0.4 0 E" pathEditMode="relative"><p:cBhvr><p:cTn dur="2000" fill="hold"/>${target("5")}</p:cBhvr></p:animMotion>`;
    const wipe = `<p:animEffect transition="in" filter="wipe(down)"><p:cBhvr><p:cTn dur="500"/>${target("5")}</p:cBhvr></p:animEffect>`;
    const odd = `<p:animEffect transition="in" filter="randombar(horizontal)"><p:cBhvr><p:cTn dur="500"/>${target("5")}</p:cBhvr></p:animEffect>`;
    const colour = `<p:animClr clrSpc="rgb" dir="cw"><p:cBhvr><p:cTn dur="500" fill="hold"/>${target("5")}</p:cBhvr><p:to><a:srgbClr val="FF0000"/></p:to></p:animClr>`;
    const media = `<p:par><p:cTn presetID="1" presetClass="mediacall" nodeType="clickEffect"><p:childTnLst><p:cmd type="call" cmd="playFrom(0.0)"><p:cBhvr><p:cTn dur="1"/>${target("5")}</p:cBhvr></p:cmd></p:childTnLst></p:cTn></p:par>`;
    const fx = read(slide(group(effect("path", "clickEffect", path) + effect("entr", "withEffect", wipe + odd) + effect("emph", "withEffect", colour)), group(media)));
    expect(fx).toHaveLength(4);
    const arc = fx[0].frames;
    expect(arc[0]).toMatchObject({ x: 0, y: 0 });
    expect(arc[arc.length - 1].x).toBeCloseTo(0.4 * 1920);
    expect(Math.min(...arc.map((f) => f.y ?? 0))).toBeLessThan(-100);
    expect(fx[1].frames).toEqual([{ t: 0, clip: "inset(0% 0% 100% 0%)" }, { t: 1, clip: "inset(0% 0% 0% 0%)" }]);
    expect(fx[2].frames).toEqual([{ t: 0, o: 0 }, { t: 1, o: 1 }]);
    expect(fx[3].frames.map((f) => f.b)).toEqual([1, 1.25]);
  });

  it("by word: each word a share of the effect's length after the one before", () => {
    const byWord = effect("entr", "clickEffect", set("5", "visible") + fade("5", "in", 500)).replace("<p:childTnLst>", '<p:iterate type="wd"><p:tmPct val="30000"/></p:iterate><p:childTnLst>');
    const fx = read(slide(group(byWord)));
    expect(fx.map((e) => e.by)).toEqual([
      { unit: "word", gap: 150 },
      { unit: "word", gap: 150 },
    ]);
    expect(cleanFx(fx)?.[0].by).toEqual({ unit: "word", gap: 150 });
  });

  it("what a shape's click starts plays on clicks of its own, after the slide's", () => {
    const trigger = (spid: string) =>
      `<p:seq concurrent="1" nextAc="seek"><p:cTn nodeType="interactiveSeq" fill="hold"><p:stCondLst><p:cond evt="onClick" delay="0"><p:tgtEl><p:spTgt spid="9"/></p:tgtEl></p:cond></p:stCondLst><p:childTnLst>${group(effect("entr", "clickEffect", set(spid, "visible")))}${group(effect("exit", "clickEffect", set(spid, "hidden")))}</p:childTnLst></p:cTn></p:seq>`;
    const xml = slide(group(effect("entr", "clickEffect", set("7", "visible")))).replace("</p:seq></p:childTnLst></p:cTn></p:par></p:tnLst>", `</p:seq>${trigger("5")}</p:childTnLst></p:cTn></p:par></p:tnLst>`);
    const all = fxOf(xml, () => box);
    expect(all.get("7")?.map((e) => e.click)).toEqual([1]);
    expect(all.get("5")?.map((e) => e.click)).toEqual([2, 3]);
  });

  it("a slide with no animations, or broken timing, has none", () => {
    expect(fxOf("<p:sld/>", () => box).size).toBe(0);
    expect(fxOf("<p:sld><p:timing><p:tnLst><p:par><p:cTn", () => box).size).toBe(0);
  });
});

describe("a slide's videos", () => {
  it("plays on its cue's click, after its wait; loops and sound from its media node; one with no cue plays as the slide goes up", () => {
    const cue = `<p:par><p:cTn presetID="1" presetClass="mediacall" presetSubtype="0" fill="hold" nodeType="clickEffect"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:cmd type="call" cmd="playFrom(0.0)"><p:cBhvr><p:cTn dur="4000" fill="hold"/>${target("5")}</p:cBhvr></p:cmd></p:childTnLst></p:cTn></p:par>`;
    const xml = slide(group(effect("entr", "clickEffect", set("7", "visible"))), group(cue))
      .replace("</p:childTnLst></p:cTn></p:par></p:tnLst>", `<p:video><p:cMediaNode vol="80000" mute="1"><p:cTn id="9" repeatCount="indefinite" fill="hold" display="0"/>${target("5")}</p:cMediaNode></p:video><p:video><p:cMediaNode vol="80000"><p:cTn id="10" fill="hold"/>${target("6")}</p:cMediaNode></p:video></p:childTnLst></p:cTn></p:par></p:tnLst>`);
    const plays = mediaOf(xml);
    expect(plays.get("5")).toEqual({ play: 2, at: 0, loops: true, muted: true });
    expect(plays.get("6")).toEqual({ play: 0, at: 0, loops: false, muted: false });
    expect(mediaOf("<p:sld/>").size).toBe(0);
  });
});

describe("formulas and paths", () => {
  it("works out PowerPoint's formulas with the shape's place", () => {
    const vars = { "#ppt_x": 0.35, "#ppt_w": 0.5 };
    expect(formula("0-#ppt_w/2", vars)).toBeCloseTo(-0.25);
    expect(formula("1+#ppt_w/2", vars)).toBeCloseTo(1.25);
    expect(formula("#ppt_x+sin(pi/2)*0.1", vars)).toBeCloseTo(0.45);
    expect(formula("2^3*(1+1)", vars)).toBe(16);
    expect(formula("#unknown+1", vars)).toBeNaN();
    expect(formula("1+", vars)).toBeNaN();
  });

  it("follows straight and curved paths, and a closed one back to its start", () => {
    expect(pathPoints("M 0 0 L 0.5 0.25 E").at(-1)).toEqual([0.5, 0.25]);
    const loop = pathPoints("M 0 0 L 0.2 0 L 0.2 0.2 Z");
    expect(loop.at(-1)).toEqual([0, 0]);
    expect(pathPoints("")).toEqual([]);
    expect(pathPoints("M 0 0 C 0 -1 1 -1 1 0").length).toBeGreaterThan(10);
  });
});

describe("what's kept from outside", () => {
  it("numbers in range, reveals only of the shapes drawn here, at most so many", () => {
    const fx = cleanFx([
      { click: 2, at: 100, dur: 500, repeat: 1, hold: true, frames: [{ t: 0, x: 1e9, o: 2, clip: "url(evil)" }, { t: 1, clip: "circle(75% at 50% 50%)" }] },
      { click: "x", frames: "nope" },
      { click: 1, dur: 500, frames: [{ t: 0, show: 1 }], p: [3, 1] },
    ]) as Fx[];
    expect(fx).toHaveLength(2);
    expect(fx[0].frames[0]).toEqual({ t: 0, x: 1920 * 3, o: 1 });
    expect(fx[0].frames[1].clip).toBe("circle(75% at 50% 50%)");
    expect(fx[1].p).toBeUndefined();
    expect(cleanFx(Array.from({ length: 500 }, () => ({ click: 1, dur: 1, frames: [{ t: 0, o: 1 }] })))?.length).toBe(80);
    expect(cleanFx("nope")).toBeUndefined();
  });
});
