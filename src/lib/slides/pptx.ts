import { strFromU8, strToU8, unzipSync, zipSync, type Unzipped } from "fflate";
import { CANVAS_H, CANVAS_W, type Layer, type LayerBuild, type LayerIntro, type LayerLoop, type Transition, type TransitionEffect, type TransitionSpeed } from "./canvas";

// A PowerPoint file, read in the browser before it's imported (slides/
// import.tsx). The import turns every slide into a picture (Cloudinary
// converts the file to a PDF), so what PowerPoint does on screen is read
// here and kept with each picture:
//
//   - each slide's transition, as the nearest of ReedArk's (canvas.ts);
//   - its speaker notes;
//   - its title, for the slide's name;
//   - its builds: things that appear (or go) on a click. A picture can't
//     show half a slide, so the file is rewritten with one copy of the slide
//     per click, each showing what that click has revealed: stepping through
//     them looks like the builds. Hidden slides are left out, as PowerPoint's
//     slideshow leaves them out.
//
// The file is plain XML in a zip. It's read and changed as text: it's
// machine-written and well-formed, and only a few known elements are touched.

/** One page of the converted file: which slide, which click of it, and how it shows. */
export interface PptxPage {
  /** The slide's place in the slideshow, from 1 (hidden slides not counted). */
  slide: number;
  /** Which click of its builds: 0 before any, up to `steps`. */
  step: number;
  /** How many clicks its builds take (0: none). */
  steps: number;
  /** How it comes onto the screen. */
  transition: Transition;
  title: string;
  notes: string;
}

export interface PreparedPptx {
  /** The file to convert: the original when nothing needed changing. */
  bytes: Uint8Array;
  /** One per page of the converted file, in order. */
  pages: PptxPage[];
  /** Whether the file was rewritten (builds became their own slides, or hidden slides went). */
  rewritten: boolean;
}

// ---- Reading XML as text ------------------------------------------------------

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The value of an attribute in a start tag. */
export function attr(tag: string, name: string): string | null {
  const m = tag.match(new RegExp(`\\s${esc(name)}="([^"]*)"`));
  return m ? m[1] : null;
}

/** Where an element starts and ends (end: just after its close), from `from`. Handles nesting. */
export function element(xml: string, name: string, from = 0): { start: number; end: number; open: string } | null {
  const opener = new RegExp(`<${esc(name)}(?=[\\s/>])[^>]*>`, "g");
  opener.lastIndex = from;
  const m = opener.exec(xml);
  if (!m) return null;
  const open = m[0];
  if (open.endsWith("/>")) return { start: m.index, end: m.index + open.length, open };
  const any = new RegExp(`<${esc(name)}(?=[\\s/>])[^>]*?(/?)>|</${esc(name)}>`, "g");
  any.lastIndex = m.index + open.length;
  let depth = 1;
  for (let t = any.exec(xml); t; t = any.exec(xml)) {
    if (t[0].startsWith("</")) depth--;
    else if (t[1] !== "/") depth++;
    if (depth === 0) return { start: m.index, end: t.index + t[0].length, open };
  }
  return null;
}

/** Every element of this name, outermost only, in order. */
export function elements(xml: string, name: string): { start: number; end: number; open: string }[] {
  const out: { start: number; end: number; open: string }[] = [];
  for (let e = element(xml, name); e; e = element(xml, name, e.end)) out.push(e);
  return out;
}

export const decode = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

/** The words of a text body: its paragraphs, one per line. */
function wordsIn(xml: string): string {
  return elements(xml, "a:p")
    .map((p) =>
      [...xml.slice(p.start, p.end).matchAll(/<a:t>([^<]*)<\/a:t>|<a:br\/>/g)]
        .map((m) => (m[0] === "<a:br/>" ? "\n" : decode(m[1])))
        .join(""),
    )
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// ---- The package -----------------------------------------------------------------

/** A path inside the zip, from a relationship's target relative to the part that has it. */
export function resolve(fromPart: string, target: string): string {
  if (target.startsWith("/")) return target.slice(1);
  const parts = fromPart.split("/").slice(0, -1);
  for (const bit of target.split("/")) {
    if (bit === "..") parts.pop();
    else if (bit !== ".") parts.push(bit);
  }
  return parts.join("/");
}

export const relsOf = (part: string) => part.replace(/([^/]+)$/, "_rels/$1.rels");

/** A part's relationships: id to target part, and type. */
export function relationships(zip: Unzipped, part: string): Map<string, { target: string; type: string }> {
  const file = zip[relsOf(part)];
  const out = new Map<string, { target: string; type: string }>();
  if (!file) return out;
  for (const m of strFromU8(file).matchAll(/<Relationship\b[^>]*>/g)) {
    const id = attr(m[0], "Id");
    const target = attr(m[0], "Target");
    if (id && target && attr(m[0], "TargetMode") !== "External") out.set(id, { target: resolve(part, target), type: attr(m[0], "Type") ?? "" });
  }
  return out;
}

// ---- Transitions -----------------------------------------------------------------

/** PowerPoint's transitions, as the nearest of ReedArk's. */
const EFFECTS: Record<string, TransitionEffect> = {
  cut: "none",
  fade: "fade",
  dissolve: "fade",
  flash: "fade",
  // Sliding the new slide in, or the old one off.
  push: "push",
  cover: "push",
  pull: "push",
  pan: "push",
  ferris: "push",
  conveyor: "push",
  // Revealing it across the screen.
  wipe: "wipe",
  split: "wipe",
  wedge: "wipe",
  wheel: "wipe",
  wheelReverse: "wipe",
  circle: "wipe",
  diamond: "wipe",
  plus: "wipe",
  strips: "wipe",
  blinds: "wipe",
  checker: "wipe",
  comb: "wipe",
  randomBar: "wipe",
  shape: "wipe",
  reveal: "wipe",
  curtains: "wipe",
  wind: "wipe",
  // Coming closer.
  zoom: "zoom",
  newsflash: "zoom",
  vortex: "zoom",
  ripple: "zoom",
  glitter: "zoom",
  honeycomb: "zoom",
};

/** A slide's transition. None at all is PowerPoint's default: the next slide just appears. */
export function transitionOf(slideXml: string): Transition {
  const t = element(slideXml, "p:transition");
  if (!t) return { effect: "none", speed: "medium" };
  const body = slideXml.slice(t.start, t.end);
  // The effect is the first element inside it (a newer one may come wrapped for older PowerPoint: the first still names it).
  const name = body.slice(t.open.length).match(/<(?:p|p14|p15):([A-Za-z]+)\b/)?.[1] ?? "";
  const effect: TransitionEffect = name in EFFECTS ? EFFECTS[name] : name && name !== "sndAc" && name !== "extLst" ? "fade" : "none";
  // Its length: p14:dur in milliseconds, else spd.
  const dur = Number(attr(t.open, "p14:dur") ?? NaN);
  const spd = attr(t.open, "spd");
  const speed: TransitionSpeed = Number.isFinite(dur) ? (dur <= 450 ? "fast" : dur >= 900 ? "slow" : "medium") : spd === "fast" ? "fast" : spd === "slow" ? "slow" : "medium";
  return { effect, speed };
}

// ---- Builds -------------------------------------------------------------------------

/** What one build effect does: a shape (or some of its paragraphs) appears or goes, on a click. */
export interface Build {
  spid: string;
  /** Only these paragraphs, from 0 (a "by paragraph" build): null for the whole shape. */
  paragraphs: [number, number] | null;
  kind: "in" | "out";
  /** The click it happens on, from 1 (0: it plays by itself as the slide opens). */
  click: number;
  /** PowerPoint's effect (presetID: 1 Appear, 10 Fade, 2 Fly In…) and its variant (a fly's direction). */
  preset: number;
  subtype: number;
}

/** The click-by-click builds of a slide's main sequence; `moves[i]`: whether click i+1 fades or flies in (not "Appear"). */
export function buildsOf(slideXml: string): { builds: Build[]; clicks: number; moves: boolean[] } {
  const none = { builds: [], clicks: 0, moves: [] };
  const timing = element(slideXml, "p:timing");
  if (!timing) return none;
  const xml = slideXml.slice(timing.start, timing.end);
  // The main sequence: the slide's clicks. (Triggers on a shape aren't followed.)
  const seqStart = xml.search(/<p:cTn\b[^>]*nodeType="mainSeq"/);
  if (seqStart < 0) return none;
  const list = element(xml, "p:childTnLst", seqStart);
  if (!list) return none;
  // The sequence's own children: each top-level <p:par> is one click (or plays by itself after the last).
  const groups: { start: number; end: number }[] = [];
  let at = list.start + list.open.length;
  for (let p = element(xml, "p:par", at); p && p.end <= list.end; p = element(xml, "p:par", at)) {
    groups.push(p);
    at = p.end;
  }
  const builds: Build[] = [];
  const moves: boolean[] = [];
  let click = 0;
  for (const g of groups) {
    const body = xml.slice(g.start, g.end);
    // A click starts it, unless it plays by itself (then it's part of the click before, or the slide's start).
    if (/nodeType="clickEffect"/.test(body)) click++;
    for (const eff of body.matchAll(/<p:cTn\b[^>]*presetClass="(entr|exit)"[^>]*>/g)) {
      const effEl = element(xml, "p:cTn", g.start + (eff.index ?? 0));
      if (!effEl) continue;
      const effXml = xml.slice(effEl.start, effEl.end);
      const target = effXml.match(/<p:spTgt\b[^>]*spid="([^"]+)"/);
      if (!target) continue;
      const range = effXml.match(/<p:pRg\b[^>]*\bst="(\d+)"[^>]*\bend="(\d+)"/);
      builds.push({ spid: target[1], paragraphs: range ? [Number(range[1]), Number(range[2])] : null, kind: eff[1] === "entr" ? "in" : "out", click, preset: Number(attr(eff[0], "presetID") ?? 0), subtype: Number(attr(eff[0], "presetSubtype") ?? 0) });
      // presetID 1 is "Appear": no movement.
      if (click > 0) moves[click - 1] = moves[click - 1] || attr(eff[0], "presetID") !== "1";
    }
  }
  const clicks = builds.reduce((n, b) => Math.max(n, b.click), 0);
  return { builds, clicks, moves };
}

/**
 * What moves by itself on a slide, by shape (spid), from its main sequence
 * before the first click: entrances that play as the slide opens (With or
 * After Previous), and Spin and motion paths repeated until the next slide
 * (a moving background: Hope Centre's deck, 2026-12-01, every slide turning
 * ten groups and gliding two). Effects on a click, and a spin or path that
 * plays only once, aren't here.
 */
export function motionsOf(slideXml: string): Map<string, { intro?: LayerIntro; loop?: LayerLoop }> {
  const out = new Map<string, { intro?: LayerIntro; loop?: LayerLoop }>();
  const timing = element(slideXml, "p:timing");
  if (!timing) return out;
  const xml = slideXml.slice(timing.start, timing.end);
  const seqStart = xml.search(/<p:cTn\b[^>]*nodeType="mainSeq"/);
  if (seqStart < 0) return out;
  const list = element(xml, "p:childTnLst", seqStart);
  if (!list) return out;
  let at = list.start + list.open.length;
  for (let g = element(xml, "p:par", at); g && g.end <= list.end; g = element(xml, "p:par", at)) {
    at = g.end;
    const body = xml.slice(g.start, g.end);
    // From the first click on, it's the clicks' (buildsOf).
    if (/nodeType="clickEffect"/.test(body)) break;
    // This group's own wait (After Previous with a delay), then each effect's.
    const groupDelay = Number(body.match(/<p:cond\b[^>]*\bdelay="(\d+)"/)?.[1] ?? 0);
    for (const eff of body.matchAll(/<p:cTn\b[^>]*presetClass="(entr|emph|path)"[^>]*>/g)) {
      const effEl = element(xml, "p:cTn", g.start + (eff.index ?? 0));
      if (!effEl) continue;
      const effXml = xml.slice(effEl.start, effEl.end);
      const spid = effXml.match(/<p:spTgt\b[^>]*spid="([^"]+)"/)?.[1];
      if (!spid) continue;
      const own = { ...out.get(spid) };
      const delay = groupDelay + Number(effXml.match(/<p:cond\b[^>]*\bdelay="(\d+)"/)?.[1] ?? 0);
      const forever = attr(eff[0], "repeatCount") === "indefinite";
      // The behaviour's own length (its inner cTn), not the effect's.
      const dur = (tag: string) => Number(effXml.match(new RegExp(`<p:${tag}\\b[\\s\\S]*?<p:cTn\\b[^>]*\\bdur="(\\d+)"`))?.[1] ?? 0);
      if (eff[1] === "entr" && !own.intro) {
        const b = buildFrom({ spid, paragraphs: null, kind: "in", click: 1, preset: Number(attr(eff[0], "presetID") ?? 0), subtype: Number(attr(eff[0], "presetSubtype") ?? 0) });
        own.intro = { effect: b.effect, ...(b.from && { from: b.from }), delay, ms: Math.max(dur("animEffect"), dur("anim"), b.effect === "appear" ? 0 : 1) || 500 };
      } else if (eff[1] === "emph" && forever) {
        // Spin: an angle in 60,000ths of a degree, a full turn (or more) each time round.
        const by = Number(effXml.match(/<p:animRot\b[^>]*\bby="(-?\d+)"/)?.[1] ?? 0);
        const ms = dur("animRot");
        if (Math.abs(by) >= 21_600_000 && ms > 0) own.loop = { ...own.loop, spin: { seconds: (ms / 1000) * (21_600_000 / Math.abs(by)), dir: by < 0 ? -1 : 1 } };
      } else if (eff[1] === "path" && forever) {
        // A straight path, in shares of the slide: from its first point to its last.
        const path = effXml.match(/<p:animMotion\b[^>]*\bpath="([^"]+)"/)?.[1] ?? "";
        const pts = [...path.matchAll(/(-?[\d.]+(?:E-?\d+)?)\s+(-?[\d.]+(?:E-?\d+)?)/gi)].map((m) => [Number(m[1]), Number(m[2])]);
        const ms = dur("animMotion");
        if (pts.length >= 2 && ms > 0) {
          const [x0, y0] = pts[0];
          const [x1, y1] = pts[pts.length - 1];
          own.loop = { ...own.loop, glide: { dx: (x1 - x0) * CANVAS_W, dy: (y1 - y0) * CANVAS_H, seconds: ms / 1000, back: attr(eff[0], "autoRev") === "1" } };
        }
      }
      out.set(spid, own);
    }
  }
  return out;
}

/** The kinds of shape in a slide's tree. */
const SHAPES = ["p:sp", "p:pic", "p:graphicFrame", "p:grpSp", "p:cxnSp"];

/** The element of the shape with this id (its own cNvPr), innermost. */
function shapeById(xml: string, spid: string): { start: number; end: number } | null {
  const marker = xml.search(new RegExp(`<p:cNvPr\\b[^>]*\\sid="${esc(spid)}"`));
  if (marker < 0) return null;
  let best: { start: number; end: number } | null = null;
  for (const name of SHAPES) {
    // The last opening of this kind before the marker that still contains it.
    const start = Math.max(xml.lastIndexOf(`<${name}>`, marker), xml.lastIndexOf(`<${name} `, marker));
    if (start < 0) continue;
    const el = element(xml, name, start);
    if (el && el.start === start && el.end > marker && (!best || el.start > best.start)) best = el;
  }
  return best;
}

/** A paragraph that keeps its place but shows nothing: its words and bullet see-through. */
export function invisibleParagraph(p: string): string {
  // Every run's words: no fill. (rPr's fill goes after a:ln, else first.)
  let out = p.replace(/<a:(r|fld)\b([^>]*)>([\s\S]*?)<\/a:\1>/g, (_whole, tag: string, attrs: string, inner: string) => {
    const rPr = inner.match(/<a:rPr\b[^>]*\/>|<a:rPr\b[^>]*>[\s\S]*?<\/a:rPr>/);
    let props: string;
    if (!rPr) props = "<a:rPr><a:noFill/></a:rPr>";
    else if (rPr[0].endsWith("/>")) props = `${rPr[0].slice(0, -2)}><a:noFill/></a:rPr>`;
    else
      props = rPr[0]
        .replace(/<a:(solidFill|gradFill|pattFill|blipFill)\b[\s\S]*?<\/a:\1>|<a:(noFill|grpFill)\/>/g, "")
        .replace(/(<a:rPr\b[^>]*>)((?:<a:ln\b[\s\S]*?<\/a:ln>|<a:ln\b[^>]*\/>)?)/, "$1$2<a:noFill/>");
    return `<a:${tag}${attrs}>${rPr ? inner.replace(rPr[0], props) : props + inner}</a:${tag}>`;
  });
  // The bullet: none (its space stays: the indent is the paragraph's own).
  const pPr = out.match(/<a:pPr\b[^>]*\/>|<a:pPr\b[^>]*>[\s\S]*?<\/a:pPr>/);
  if (!pPr) out = out.replace(/^<a:p\b[^>]*>/, (open) => `${open}<a:pPr><a:buNone/></a:pPr>`);
  else if (pPr[0].endsWith("/>")) out = out.replace(pPr[0], `${pPr[0].slice(0, -2)}><a:buNone/></a:pPr>`);
  else {
    let body = pPr[0].replace(/<a:(buNone|buAutoNum|buChar)\b[^>]*\/>|<a:buBlip\b[\s\S]*?<\/a:buBlip>/g, "");
    const after = body.search(/<a:(tabLst|defRPr|extLst)\b/);
    body = after >= 0 ? `${body.slice(0, after)}<a:buNone/>${body.slice(after)}` : body.replace(/<\/a:pPr>$/, "<a:buNone/></a:pPr>");
    out = out.replace(pPr[0], body);
  }
  return out;
}

/** The slide as it looks after `step` clicks: what hasn't come yet (or has gone) is taken out. */
export function slideAtStep(slideXml: string, builds: Build[], step: number): string {
  // Each shape (or paragraph range) shows as its last build by now left it; before any, the opposite of its first.
  const byTarget = new Map<string, Build[]>();
  for (const b of builds) {
    const key = `${b.spid}|${b.paragraphs ? b.paragraphs.join("-") : ""}`;
    byTarget.set(key, [...(byTarget.get(key) ?? []), b]);
  }
  const hidden: { spid: string; paragraphs: [number, number] | null }[] = [];
  for (const list of byTarget.values()) {
    const happened = list.filter((b) => b.click <= step);
    const visible = happened.length ? happened[happened.length - 1].kind === "in" : list[0].kind === "out";
    if (!visible) hidden.push({ spid: list[0].spid, paragraphs: list[0].paragraphs });
  }
  let xml = slideXml;
  // Paragraphs made see-through first (they keep their place, as in PowerPoint), then whole shapes out.
  for (const h of hidden.filter((x) => x.paragraphs)) {
    const el = shapeById(xml, h.spid);
    if (!el) continue;
    const shape = xml.slice(el.start, el.end);
    const body = element(shape, "p:txBody");
    if (!body) continue;
    const paras = elements(shape.slice(0, body.end), "a:p").filter((p) => p.start >= body.start);
    const [from, to] = h.paragraphs!;
    let next = shape;
    for (let i = Math.min(to, paras.length - 1); i >= from; i--) {
      const p = paras[i];
      next = next.slice(0, p.start) + invisibleParagraph(next.slice(p.start, p.end)) + next.slice(p.end);
    }
    xml = xml.slice(0, el.start) + next + xml.slice(el.end);
  }
  for (const h of hidden.filter((x) => !x.paragraphs)) {
    const el = shapeById(xml, h.spid);
    if (el) xml = xml.slice(0, el.start) + xml.slice(el.end);
  }
  return xml;
}

// ---- The whole file ---------------------------------------------------------------

const SLIDE_TYPE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide";
const NOTES_TYPE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide";
const SLIDE_CONTENT = "application/vnd.openxmlformats-officedocument.presentationml.slide+xml";

/** The title placeholder's words. */
export function titleOf(slideXml: string): string {
  for (const sp of elements(slideXml, "p:sp")) {
    const shape = slideXml.slice(sp.start, sp.end);
    if (/<p:ph\b[^>]*type="(title|ctrTitle)"/.test(shape)) return wordsIn(shape).replace(/\s+/g, " ").trim().slice(0, 100);
  }
  return "";
}

/** The speaker notes: the notes page's body placeholder. */
export function notesOf(zip: Unzipped, slidePart: string): string {
  const notes = [...relationships(zip, slidePart).values()].find((r) => r.type === NOTES_TYPE);
  const file = notes && zip[notes.target];
  if (!file) return "";
  const xml = strFromU8(file);
  for (const sp of elements(xml, "p:sp")) {
    const shape = xml.slice(sp.start, sp.end);
    if (/<p:ph\b[^>]*type="body"/.test(shape)) return wordsIn(shape).slice(0, 2000);
  }
  return "";
}

/** The slides of a PowerPoint, in show order (hidden ones too, marked): their parts in the zip, and their XML. */
export function slidesInOrder(zip: Unzipped): { part: string; xml: string; hidden: boolean }[] {
  const presPart = "ppt/presentation.xml";
  if (!zip[presPart]) return [];
  const pres = strFromU8(zip[presPart]);
  const rels = relationships(zip, presPart);
  const list = element(pres, "p:sldIdLst");
  if (!list) return [];
  return elements(pres.slice(list.start, list.end), "p:sldId").flatMap((e) => {
    const rel = rels.get(attr(e.open, "r:id") ?? "");
    if (!rel || !zip[rel.target]) return [];
    const xml = strFromU8(zip[rel.target]);
    const sld = element(xml, "p:sld");
    return [{ part: rel.target, xml, hidden: !!sld && attr(sld.open, "show") === "0" }];
  });
}

/** Reads a PowerPoint file, and rewrites it when its builds (or hidden slides) need it. */
export function preparePptx(bytes: Uint8Array): PreparedPptx {
  const zip = unzipSync(bytes);
  const presPart = "ppt/presentation.xml";
  if (!zip[presPart]) return { bytes, pages: [], rewritten: false };
  let pres = strFromU8(zip[presPart]);
  const presRels = relationships(zip, presPart);
  const list = element(pres, "p:sldIdLst");
  if (!list) return { bytes, pages: [], rewritten: false };
  const ids = elements(pres.slice(list.start, list.end), "p:sldId").map((e) => ({ tag: e.open, rid: attr(e.open, "r:id") ?? "" }));

  const slides: { tag: string; part: string; xml: string; hidden: boolean; builds: ReturnType<typeof buildsOf> }[] = [];
  for (const id of ids) {
    const rel = presRels.get(id.rid);
    if (!rel || !zip[rel.target]) continue;
    const xml = strFromU8(zip[rel.target]);
    const sld = element(xml, "p:sld");
    slides.push({ tag: id.tag, part: rel.target, xml, hidden: !!sld && attr(sld.open, "show") === "0", builds: buildsOf(xml) });
  }

  const pages: PptxPage[] = [];
  let n = 0;
  for (const s of slides) {
    if (s.hidden) continue;
    n++;
    const transition = transitionOf(s.xml);
    const title = titleOf(s.xml);
    const notes = notesOf(zip, s.part);
    const steps = s.builds.clicks;
    for (let step = 0; step <= steps; step++) {
      // A click's picture comes in as its build did: a quick fade for one that moved, at once for "Appear".
      const t: Transition = step === 0 ? transition : { effect: s.builds.moves[step - 1] ? "fade" : "none", speed: "fast" };
      pages.push({ slide: n, step, steps, transition: t, title, notes: step === 0 ? notes : "" });
    }
  }

  if (!slides.some((s) => s.hidden || s.builds.clicks > 0)) return { bytes, pages, rewritten: false };

  // The rewrite: hidden slides out of the show, and each built slide followed by a copy per click.
  let types = strFromU8(zip["[Content_Types].xml"]);
  let presRelsXml = strFromU8(zip[relsOf(presPart)]);
  let nextSlide = Math.max(0, ...Object.keys(zip).map((k) => Number(k.match(/^ppt\/slides\/slide(\d+)\.xml$/)?.[1] ?? 0))) + 1;
  let nextRel = Math.max(0, ...[...presRelsXml.matchAll(/Id="rId(\d+)"/g)].map((m) => Number(m[1]))) + 1;
  let nextId = Math.max(255, ...ids.map((i) => Number(attr(i.tag, "id") ?? 0))) + 1;
  const newList: string[] = [];
  for (const s of slides) {
    if (s.hidden) continue;
    newList.push(s.tag);
    const steps = s.builds.clicks;
    if (steps === 0) continue;
    // The original becomes the first picture (nothing revealed yet), then a copy per click.
    zip[s.part] = strToU8(slideAtStep(s.xml, s.builds.builds, 0));
    const rels = zip[relsOf(s.part)] ? strFromU8(zip[relsOf(s.part)]) : null;
    for (let step = 1; step <= steps; step++) {
      const part = `ppt/slides/slide${nextSlide}.xml`;
      zip[part] = strToU8(slideAtStep(s.xml, s.builds.builds, step));
      // Its own relationships: the same layout and pictures, but not the notes page (that stays the original's).
      if (rels) zip[relsOf(part)] = strToU8(rels.replace(/<Relationship\b[^>]*Type="[^"]*\/notesSlide"[^>]*\/>/g, ""));
      types = types.replace("</Types>", `<Override PartName="/${part}" ContentType="${SLIDE_CONTENT}"/></Types>`);
      presRelsXml = presRelsXml.replace("</Relationships>", `<Relationship Id="rId${nextRel}" Type="${SLIDE_TYPE}" Target="slides/slide${nextSlide}.xml"/></Relationships>`);
      newList.push(`<p:sldId id="${nextId}" r:id="rId${nextRel}"/>`);
      nextSlide++;
      nextRel++;
      nextId++;
    }
  }
  pres = pres.slice(0, list.start) + `<p:sldIdLst>${newList.join("")}</p:sldIdLst>` + pres.slice(list.end);
  zip[presPart] = strToU8(pres);
  zip[relsOf(presPart)] = strToU8(presRelsXml);
  zip["[Content_Types].xml"] = strToU8(types);
  // Pictures and media are compressed already: stored as they are (quicker for a big deck), the XML compressed.
  const out: Record<string, [Uint8Array, { level: 0 | 6 }]> = {};
  for (const [name, data] of Object.entries(zip)) out[name] = [data, { level: /\.xml$|\.rels$/.test(name) ? 6 : 0 }];
  return { bytes: zipSync(out), pages, rewritten: true };
}

// ---- Animations as layer builds -------------------------------------------------

/** PowerPoint's entrance, as the nearest of ReedArk's. */
function buildFrom(b: Build): LayerBuild {
  const step = Math.max(1, b.click);
  if (b.preset === 1) return { effect: "appear", step };
  if (b.preset === 2 || b.preset === 3 || b.preset === 47 || b.preset === 42) {
    // Fly In's variant: where it comes from.
    const from = b.subtype === 1 ? "top" : b.subtype === 2 ? "right" : b.subtype === 8 ? "left" : "bottom";
    return { effect: "fly", step, from };
  }
  if (b.preset === 22 || b.preset === 16 || b.preset === 18) return { effect: "wipe", step };
  if (b.preset === 53 || b.preset === 21 || b.preset === 23 || b.preset === 31) return { effect: "zoom", step };
  return { effect: "fade", step };
}

/** A layer's animations from the slide's builds of its shape: its entrance (by paragraph or whole) and when it leaves. */
export function animationOf(builds: Build[], spid: string): Pick<Layer, "build" | "leave"> {
  const mine = builds.filter((b) => b.spid === spid && b.click > 0);
  const ins = mine.filter((b) => b.kind === "in").sort((a, b) => a.click - b.click);
  const out = mine.find((b) => b.kind === "out");
  if (!ins.length) return out ? { leave: out.click } : {};
  const byParagraph = ins.some((b) => b.paragraphs);
  return { build: { ...buildFrom(ins[0]), ...(byParagraph && { paragraphs: true }) }, ...(out && { leave: out.click }) };
}
