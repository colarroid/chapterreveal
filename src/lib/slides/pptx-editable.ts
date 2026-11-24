import { strFromU8, strToU8, unzipSync, zipSync, type Unzipped } from "fflate";
import { CANVAS_H, CANVAS_W, markWords, MAX_LAYERS, type MarkStyle, type TextMark, type CanvasDoc, type CanvasFont, type ImageLayer, type Layer, type LayerBuild, type ShapeLayer, type TextLayer, type Transition } from "./canvas";
import { attr, buildsOf, decode, element, elements, notesOf, relationships, titleOf, transitionOf, type Build } from "./pptx";

// A PowerPoint file made into designed (canvas) slides that can be changed in
// ReedArk: every text box becomes a text layer, in its place, with its size,
// colour, alignment and font as near as ReedArk has, and its animation
// (canvas.ts builds). Everything else on the slide (its background, shapes,
// pictures, tables, charts) stays exactly as designed: the file is rewritten
// with the words taken out, converted to a picture per slide (the import,
// api/slides/import), and the picture goes under the words. Pictures and
// shapes that animate come out of the picture and become layers of their own,
// so they can come in on their click too.
//
// Like pptx.ts, the file is read as text: it's machine-written XML in a zip.

/** A layer whose picture is still inside the file: uploaded by the import, then its address replaces `src`. */
export const MEDIA = "media:";
/** The layer that becomes the slide's picture (all but the words), once it's converted. */
export const PAGE_PICTURE = "page:";
/** A text layer whose words are shown as designed: its key (its colour on the words-by-box page) follows. */
export const WORDS_PICTURE = "words:";
/** The width the words-only pages are drawn at (sharp at full screen). */
export const WORDS_W = 2400;

export interface EditableSlide {
  title: string;
  notes: string;
  /** The page: the slide's picture (PAGE_PICTURE) and its words and moving parts, as layers. */
  doc: CanvasDoc;
}

export interface EditablePptx {
  /**
   * The file to convert: each slide without its words (and without what
   * became layers); then each slide's words alone, on black; again on white;
   * and again with each text box in its own colour (WORD_COLOURS). From these
   * the import makes each text box's words, as designed, see-through
   * (lib/slides/word-pictures.ts). Hidden slides left out.
   */
  bytes: Uint8Array;
  slides: EditableSlide[];
  /** The pictures layers need, by the name their `src` gives after MEDIA. */
  media: Record<string, Uint8Array>;
}

const EMU_PER_PT = 12700;

// ---- Colours ---------------------------------------------------------------------

const hex = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, "0");

/** A colour lightened or darkened as PowerPoint's lumMod and lumOff do (in HSL). */
function shade(rgb: string, lumMod: number, lumOff: number): string {
  const r = parseInt(rgb.slice(0, 2), 16) / 255;
  const g = parseInt(rgb.slice(2, 4), 16) / 255;
  const b = parseInt(rgb.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  let l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h /= 6;
  }
  l = Math.min(1, Math.max(0, l * lumMod + lumOff));
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const ch = (t: number) => {
    const u = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
    return u < 1 / 6 ? p + (q - p) * 6 * u : u < 1 / 2 ? q : u < 2 / 3 ? p + (q - p) * (2 / 3 - u) * 6 : p;
  };
  return s === 0 ? `#${hex(l * 255).repeat(3)}` : `#${hex(ch(h + 1 / 3) * 255)}${hex(ch(h) * 255)}${hex(ch(h - 1 / 3) * 255)}`;
}

/** The theme's colours, by name (dk1, lt1, accent1…), with the names text uses for them. */
function themeColours(themeXml: string): Record<string, string> {
  const out: Record<string, string> = {};
  const scheme = element(themeXml, "a:clrScheme");
  if (!scheme) return out;
  const xml = themeXml.slice(scheme.start, scheme.end);
  for (const name of ["dk1", "lt1", "dk2", "lt2", "accent1", "accent2", "accent3", "accent4", "accent5", "accent6", "hlink", "folHlink"]) {
    const el = element(xml, `a:${name}`);
    if (!el) continue;
    const body = xml.slice(el.start, el.end);
    const v = body.match(/<a:srgbClr\b[^>]*val="([0-9A-Fa-f]{6})"/)?.[1] ?? body.match(/<a:sysClr\b[^>]*lastClr="([0-9A-Fa-f]{6})"/)?.[1];
    if (v) out[name] = v.toLowerCase();
  }
  // As text and backgrounds name them (the usual colour map).
  Object.assign(out, { tx1: out.dk1, bg1: out.lt1, tx2: out.dk2, bg2: out.lt2 });
  return out;
}

/** The colour of a fill element's body (srgbClr or schemeClr, with its lightening), or null. */
function colourIn(xml: string, theme: Record<string, string>): string | null {
  const m = xml.match(/<a:(srgbClr|schemeClr)\b[^>]*val="([^"]+)"[^>]*?(\/>|>([\s\S]*?)<\/a:\1>)/);
  if (!m) return null;
  const base = m[1] === "srgbClr" ? m[2].toLowerCase() : theme[m[2]];
  if (!base || !/^[0-9a-f]{6}$/.test(base)) return null;
  const mods = m[4] ?? "";
  const lumMod = Number(mods.match(/<a:lumMod\b[^>]*val="(\d+)"/)?.[1] ?? 100000) / 100000;
  const lumOff = Number(mods.match(/<a:lumOff\b[^>]*val="(\d+)"/)?.[1] ?? 0) / 100000;
  let out = lumMod !== 1 || lumOff !== 0 ? shade(base, lumMod, lumOff).slice(1) : base;
  // A tint mixes it with white (75%: three parts colour, one part white); a shade, with black.
  const tint = mods.match(/<a:tint\b[^>]*val="(\d+)"/)?.[1];
  const dark = mods.match(/<a:shade\b[^>]*val="(\d+)"/)?.[1];
  const mix = (f: (c: number) => number) => [0, 2, 4].map((i) => hex(f(parseInt(out.slice(i, i + 2), 16)))).join("");
  if (tint) out = mix((c) => c * (Number(tint) / 100000) + 255 * (1 - Number(tint) / 100000));
  if (dark) out = mix((c) => c * (Number(dark) / 100000));
  return `#${out}`;
}

/** The solid fill directly in this snippet (not a line's), as a colour. */
function solidFill(xml: string, theme: Record<string, string>): string | null {
  const withoutLines = xml.replace(/<a:ln\b[\s\S]*?<\/a:ln>/g, "");
  const fill = element(withoutLines, "a:solidFill");
  return fill ? colourIn(withoutLines.slice(fill.start, fill.end), theme) : null;
}

// ---- Fonts ---------------------------------------------------------------------------

/** ReedArk's own fonts, by the name a PowerPoint would give them: the same font, not a stand-in. */
const OWN_FONTS: [RegExp, CanvasFont][] = [
  [/^inter\b/i, "inter"],
  [/^source serif/i, "serif"],
  [/^geist\b/i, "sans"],
  [/^montserrat\b/i, "bold"],
  [/^playfair/i, "elegant"],
  [/^bebas neue\b/i, "tall"],
];
/** The ReedArk font that is this PowerPoint font, if there is one. */
export const sameFont = (face: string): CanvasFont | null => OWN_FONTS.find(([re]) => re.test(face.trim()))?.[1] ?? null;

/** The nearest of ReedArk's faces to a PowerPoint font. */
export function nearestFont(face: string): CanvasFont {
  const f = face.toLowerCase();
  if (/script|brush|hand|vibes|pacifico|lobster|dancing|allura|great vibes|kaushan/.test(f)) return "elegant";
  if (/condensed|narrow|oswald|bebas|impact|anton|league gothic|compressed|teko/.test(f)) return "tall";
  if (/times|georgia|garamond|cambria|serif|baskerville|book antiqua|palatino|playfair|merriweather|lora|didot|bodoni/.test(f) && !/sans/.test(f)) return "serif";
  if (/black|heavy|montserrat|poppins|raleway/.test(f)) return "bold";
  if (/inter|segoe|helvetica|arial|calibri|roboto|open sans|lato|source sans/.test(f)) return "sans";
  return "sans";
}

// ---- Placement ---------------------------------------------------------------------

/** A shape's box, in the slide's own units (EMU). */
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  rot: number;
}

/** A group's mapping from its children's units to its parent's. */
type Place = (b: Box) => Box;
const asIs: Place = (b) => b;

/** The box in an xfrm, if it has one. */
function boxIn(xml: string): Box | null {
  const xf = element(xml, "a:xfrm");
  if (!xf) return null;
  const x = xml.slice(xf.start, xf.end);
  const off = x.match(/<a:off\b[^>]*x="(-?\d+)"[^>]*y="(-?\d+)"/);
  const ext = x.match(/<a:ext\b[^>]*cx="(\d+)"[^>]*cy="(\d+)"/);
  if (!off || !ext) return null;
  return { x: Number(off[1]), y: Number(off[2]), w: Number(ext[1]), h: Number(ext[2]), rot: Number(attr(xf.open, "rot") ?? 0) / 60000 };
}

/** A placeholder's kind and number. */
function placeholderOf(shape: string): { type: string; idx: string | null } | null {
  const ph = shape.match(/<p:ph\b[^>]*>/)?.[0];
  if (!ph) return null;
  return { type: attr(ph, "type") ?? "body", idx: attr(ph, "idx") };
}

/** The same placeholder on a layout or master: by number, else by kind. */
function matchingPlaceholder(partXml: string | null, ph: { type: string; idx: string | null }): string | null {
  if (!partXml) return null;
  const shapes = elements(partXml, "p:sp").map((e) => partXml.slice(e.start, e.end));
  const kind = (t: string) => (t === "ctrTitle" ? "title" : t === "subTitle" || t === "obj" ? "body" : t);
  return (
    (ph.idx && shapes.find((s) => placeholderOf(s)?.idx === ph.idx)) ||
    shapes.find((s) => {
      const o = placeholderOf(s);
      return o && kind(o.type) === kind(ph.type);
    }) ||
    null
  );
}

// ---- Text ----------------------------------------------------------------------------

/** The first match of a pattern across the places a style can come from, nearest first. */
const firstOf = (sources: (string | null | undefined)[], re: RegExp): string | null => {
  for (const s of sources) {
    const m = s?.match(re);
    if (m) return m[1];
  }
  return null;
};

/** The first-level style in a list style (lstStyle, or the master's titleStyle and bodyStyle). */
const levelOne = (xml: string | null | undefined) => {
  if (!xml) return null;
  const el = element(xml, "a:lvl1pPr");
  return el ? xml.slice(el.start, el.end) : null;
};
const listStyle = (shape: string | null) => {
  if (!shape) return null;
  const el = element(shape, "a:lstStyle");
  return el ? shape.slice(el.start, el.end) : null;
};

interface TextContext {
  /** A drawn shape's own text colour and alignment (its style), when the words don't set them. */
  shapeText?: { color: string | null; center: boolean };
  theme: Record<string, string>;
  fonts: { major: string; minor: string };
  /** Where styles are inherited from, nearest first: the layout's and master's placeholder, and the master's text style. */
  layoutShape: string | null;
  masterShape: string | null;
  masterStyle: string | null;
  scale: number;
}

/** A text box as a text layer (and whether its font is one ReedArk has), or null when it says nothing. */
function textLayer(shape: string, box: Box, ctx: TextContext, id: string): (TextLayer & { sameFont?: boolean }) | null {
  const body = element(shape, "p:txBody");
  if (!body) return null;
  const txt = shape.slice(body.start, body.end);
  const paras = elements(txt, "a:p").map((p) => txt.slice(p.start, p.end));
  const ph = placeholderOf(shape);
  const isBody = !!ph && ph.type !== "title" && ph.type !== "ctrTitle" && ph.type !== "subTitle";
  const inherited = [listStyle(shape), listStyle(ctx.layoutShape), listStyle(ctx.masterShape), ctx.masterStyle].map(levelOne);

  // The words, a paragraph a line, with its bullet when it has one.
  const bulletInherited = isBody ? firstOf(inherited, /<a:buChar\b[^>]*char="([^"]*)"/) : null;
  // Each paragraph: its bullet and indent, then its runs of words (each run with its own style).
  const parts = paras.map((p) => {
    const runs = [...p.matchAll(/<a:(r|fld)\b[\s\S]*?<\/a:\1>|<a:br\b[^>]*\/>/g)].map((m) =>
      m[0].startsWith("<a:br") ? { text: " ", rPr: "" } : { text: decode(m[0].match(/<a:t>([^<]*)<\/a:t>/)?.[1] ?? ""), rPr: m[0].match(/<a:rPr\b[^>]*\/>|<a:rPr\b[^>]*>[\s\S]*?<\/a:rPr>/)?.[0] ?? "" },
    );
    if (!runs.map((r) => r.text).join("").trim()) return { prefix: "", runs: [] as typeof runs };
    const pPr = p.match(/<a:pPr\b[^>]*\/>|<a:pPr\b[^>]*>[\s\S]*?<\/a:pPr>/)?.[0] ?? "";
    const level = Number(attr(pPr, "lvl") ?? 0);
    const bullet = /<a:buNone\/>/.test(pPr) ? null : (pPr.match(/<a:buChar\b[^>]*char="([^"]*)"/)?.[1] ?? (/<a:buAutoNum\b/.test(pPr) ? "•" : bulletInherited));
    return { prefix: `${"   ".repeat(level)}${bullet ? `${decode(bullet)} ` : ""}`, runs };
  });
  const lines = parts.map((p) => (p.runs.length ? p.prefix + p.runs.map((r) => r.text).join("") : ""));
  // Trailing empty paragraphs aren't seen.
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  if (!lines.some((l) => l.trim())) return null;

  const firstRun = paras.map((p) => p.match(/<a:r>[\s\S]*?<\/a:r>|<a:r\b[\s\S]*?<\/a:r>/)?.[0]).find(Boolean) ?? "";
  const rPr = firstRun.match(/<a:rPr\b[^>]*\/>|<a:rPr\b[^>]*>[\s\S]*?<\/a:rPr>/)?.[0] ?? "";
  const pPr0 = paras[0]?.match(/<a:pPr\b[^>]*\/>|<a:pPr\b[^>]*>[\s\S]*?<\/a:pPr>/)?.[0] ?? "";
  const defs = inherited.map((l) => l?.match(/<a:defRPr\b[^>]*\/>|<a:defRPr\b[^>]*>[\s\S]*?<\/a:defRPr>/)?.[0] ?? null);

  // Size: in hundredths of a point; shrunk to fit when PowerPoint shrank it.
  const sz = Number(firstOf([rPr, ...defs], /\ssz="(\d+)"/) ?? (ph?.type === "title" || ph?.type === "ctrTitle" ? 4400 : 1800));
  const fontScale = Number(txt.match(/<a:normAutofit\b[^>]*fontScale="(\d+)"/)?.[1] ?? 100000) / 100000;
  const size = (sz / 100) * fontScale * EMU_PER_PT * ctx.scale;
  // A drawn shape's own style comes before the master's general text style.
  const nearDefs = ctx.shapeText ? defs.slice(0, 1) : defs;
  const color = solidFill(rPr, ctx.theme) ?? nearDefs.map((d) => (d ? solidFill(d, ctx.theme) : null)).find(Boolean) ?? ctx.shapeText?.color ?? `#${ctx.theme.tx1 ?? "000000"}`;
  const bold = firstOf([rPr, ...defs], /\sb="(1|0|true|false)"/);
  const italic = firstOf([rPr, ...defs], /\si="(1|0|true|false)"/);
  const algn = firstOf([pPr0, ...(ctx.shapeText ? inherited.slice(0, 1) : inherited)], /\salgn="(\w+)"/) ?? (ph?.type === "ctrTitle" || ph?.type === "subTitle" || ctx.shapeText?.center ? "ctr" : "l");
  const bodyPrs = [txt, ctx.layoutShape, ctx.masterShape].map((s) => s?.match(/<a:bodyPr\b[^>]*>/)?.[0] ?? null);
  const anchor = firstOf(bodyPrs, /\sanchor="(\w+)"/) ?? (ph?.type === "title" || ph?.type === "ctrTitle" ? "ctr" : "t");
  const face = firstOf([rPr, ...defs], /<a:latin\b[^>]*typeface="([^"]+)"/) ?? (ph?.type === "title" || ph?.type === "ctrTitle" ? "+mj-lt" : "+mn-lt");
  const lnPct = Number(firstOf([pPr0, ...inherited], /<a:lnSpc>\s*<a:spcPct\b[^>]*val="(\d+)"/) ?? 100000) / 100000;
  // The space before each paragraph, as part of the line (ReedArk's text has one line height).
  const beforePct = Number(firstOf([pPr0, ...inherited], /<a:spcBef>\s*<a:spcPct\b[^>]*val="(\d+)"/) ?? 0) / 100000;
  const beforePts = Number(firstOf([pPr0, ...inherited], /<a:spcBef>\s*<a:spcPts\b[^>]*val="(\d+)"/) ?? 0) / sz;
  const before = paras.length > 1 ? beforePct || beforePts : 0;

  // The box, inside its margins.
  const bodyPr = bodyPrs[0] ?? "";
  const ins = (name: string, fallback: number) => Number(attr(bodyPr, name) ?? fallback) * ctx.scale;
  const l = ins("lIns", 91440);
  const r = ins("rIns", 91440);
  const t = ins("tIns", 45720);
  const b = ins("bIns", 45720);
  return {
    id,
    type: "text",
    x: box.x + l,
    y: box.y + t,
    w: Math.max(4, box.w - l - r),
    h: Math.max(4, box.h - t - b),
    rotation: box.rot,
    opacity: 1,
    text: lines.join("\n"),
    ...((): { marks?: TextMark[] } => {
      // Runs styled apart from the first (a bold word, a colour, a bigger size): marks on their words.
      let text = "";
      let marks: TextMark[] | undefined;
      const baseBold = bold === "1" || bold === "true";
      const baseItalic = italic === "1" || italic === "true";
      lines.forEach((line, i) => {
        if (i > 0) text += "\n";
        const part = parts[i];
        if (!part.runs.length) return;
        text += part.prefix;
        for (const r of part.runs) {
          const at = text.length;
          text += r.text;
          if (!r.rPr || !r.text) continue;
          const b = attr(r.rPr, "b");
          const it = attr(r.rPr, "i");
          const u = attr(r.rPr, "u");
          const runSize = attr(r.rPr, "sz");
          const runColour = solidFill(r.rPr, ctx.theme);
          const style: MarkStyle = {
            ...(b !== null && (b === "1" || b === "true") !== baseBold && { bold: b === "1" || b === "true" }),
            ...(it !== null && (it === "1" || it === "true") !== baseItalic && { italic: it === "1" || it === "true" }),
            ...(u !== null && u !== "none" && { underline: true }),
            ...(runColour && runColour !== color && { color: runColour }),
            ...(runSize && Math.abs(Number(runSize) - sz) >= 100 && { size: Math.min(600, Math.max(8, Math.round((Number(runSize) / 100) * fontScale * EMU_PER_PT * ctx.scale))) }),
          };
          if (Object.keys(style).length) marks = markWords(text, marks, at, at + r.text.length, style);
        }
      });
      return marks ? { marks } : {};
    })(),
    ...((): { font: CanvasFont; sameFont?: boolean } => {
      const name = face === "+mj-lt" ? ctx.fonts.major : face === "+mn-lt" ? ctx.fonts.minor : face;
      const own = sameFont(name);
      return own ? { font: own, sameFont: true } : { font: nearestFont(name) };
    })(),
    size: Math.min(600, Math.max(8, Math.round(size))),
    weight: bold === "1" || bold === "true" ? 700 : 400,
    color,
    align: algn === "ctr" ? "center" : algn === "r" ? "right" : "left",
    valign: anchor === "ctr" ? "middle" : anchor === "b" ? "bottom" : "top",
    lineHeight: Math.min(3, Math.max(0.7, Math.round((1.2 * lnPct + before) * 100) / 100)),
    letterSpacing: 0,
    italic: italic === "1" || italic === "true",
    uppercase: false,
    shadow: false,
  };
}

// ---- Animations ------------------------------------------------------------------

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

// ---- Shapes ------------------------------------------------------------------------

/** Takes the words out of a text box (its paragraphs stay, empty): they're a layer now. */
function withoutWords(shape: string): string {
  const body = element(shape, "p:txBody");
  if (!body) return shape;
  const txt = shape.slice(body.start, body.end).replace(/<a:(r|fld)\b[\s\S]*?<\/a:\1>/g, "").replace(/<a:br\b[^>]*\/>|<a:br\b[^>]*>[\s\S]*?<\/a:br>/g, "");
  return shape.slice(0, body.start) + txt + shape.slice(body.end);
}

interface Found {
  layers: Layer[];
  /** The text boxes whose words are shown as designed, each with its key (its colour on the words-by-box page). */
  words: Map<string, number>;
  /** The slide's XML with the words (and moving parts) taken out. */
  xml: string;
  media: { id: string; part: string }[];
}

const MEDIA_TYPES = /\.(png|jpe?g|webp)$/i;

/** Walks a slide's shapes: text into layers, moving pictures and plain moving shapes into layers, the rest left in the picture. */
function readShapes(
  slideXml: string,
  slidePart: string,
  zip: Unzipped,
  ctx: Omit<TextContext, "layoutShape" | "masterShape" | "masterStyle">,
  parts: { layout: string | null; master: string | null },
  toPage: (b: Box) => Box,
  slideNo: number,
): Found {
  const builds = buildsOf(slideXml).builds;
  const words = new Map<string, number>();
  /**
   * A text layer's words as designed: a picture of them, made by the import
   * from the slide's words-only pages, in place of the text until it's
   * edited. Not for turned text, or text that comes in a line at a time (a
   * picture can't).
   */
  const withPicture = ({ sameFont: same, ...t }: TextLayer & { sameFont?: boolean }, box: Box, spid: string): TextLayer => {
    if (box.rot || t.build?.paragraphs) return t;
    // Its colour on the slide's words-by-box page: which of the words are its own (lib/slides/word-pictures.ts).
    const key = words.size;
    if (key >= WORD_COLOURS.length) return t;
    words.set(spid, key);
    return { ...t, picture: { src: `${WORDS_PICTURE}${key}`, dx: 0, dy: 0, dw: 1, dh: 1, ...(same && { same: true }) } };
  };
  const rels = relationships(zip, slidePart);
  const layers: Layer[] = [];
  const media: { id: string; part: string }[] = [];
  const cuts: { start: number; end: number; replace: string }[] = [];
  const masterStyles = parts.master ? (element(parts.master, "p:txStyles") ? parts.master.slice(element(parts.master, "p:txStyles")!.start, element(parts.master, "p:txStyles")!.end) : null) : null;
  const styleFor = (ph: { type: string } | null) => {
    if (!masterStyles) return null;
    const name = !ph ? "p:otherStyle" : ph.type === "title" || ph.type === "ctrTitle" ? "p:titleStyle" : "p:bodyStyle";
    const el = element(masterStyles, name);
    return el ? masterStyles.slice(el.start, el.end) : null;
  };

  const tree = element(slideXml, "p:spTree");
  if (!tree) return { layers, words, xml: slideXml, media };

  const walk = (from: number, to: number, place: Place) => {
    let at = from;
    for (;;) {
      // The next shape of any kind at this level.
      const next = ["p:sp", "p:pic", "p:grpSp", "p:graphicFrame", "p:cxnSp"]
        .map((name) => ({ name, el: element(slideXml, name, at) }))
        .filter((c) => c.el && c.el.start < to)
        .sort((a, b) => a.el!.start - b.el!.start)[0];
      if (!next) return;
      const el = next.el!;
      at = el.end;
      const xml = slideXml.slice(el.start, el.end);
      const spid = xml.match(/<p:cNvPr\b[^>]*\sid="(\d+)"/)?.[1] ?? "";
      const id = `s${slideNo}-${spid}`.slice(0, 40);
      if (next.name === "p:grpSp") {
        // A group: its children are placed by its own box and their units.
        const g = xml.match(/<p:grpSpPr\b[\s\S]*?<\/p:grpSpPr>/)?.[0] ?? "";
        const box = boxIn(g);
        const ch = g.match(/<a:chOff\b[^>]*x="(-?\d+)"[^>]*y="(-?\d+)"[\s\S]*?<a:chExt\b[^>]*cx="(\d+)"[^>]*cy="(\d+)"/);
        const inner: Place = box && ch ? (b) => {
          const sx = Number(ch[3]) ? box.w / Number(ch[3]) : 1;
          const sy = Number(ch[4]) ? box.h / Number(ch[4]) : 1;
          return place({ x: box.x + (b.x - Number(ch[1])) * sx, y: box.y + (b.y - Number(ch[2])) * sy, w: b.w * sx, h: b.h * sy, rot: b.rot + box.rot });
        } : place;
        const open = element(slideXml, "p:grpSpPr", el.start);
        walk(open ? open.end : el.start + 1, el.end, inner);
        continue;
      }
      const anim = animationOf(builds, spid);
      if (next.name === "p:pic") {
        // A picture: a layer of its own, unless it's cropped or shaped (then it stays in the slide's picture, as designed).
        if (/<a:srcRect\b[^>]*\s[ltrb]="-?\d+"/.test(xml) || /<a:prstGeom\b[^>]*prst="(?!rect")/.test(xml)) continue;
        const embed = xml.match(/<a:blip\b[^>]*r:embed="([^"]+)"/)?.[1];
        const part = embed ? rels.get(embed)?.target : undefined;
        const box = boxIn(xml);
        if (!part || !box || !MEDIA_TYPES.test(part) || !zip[part]) continue;
        const p = toPage(place(box));
        layers.push({ id, type: "image", src: `${MEDIA}${part}`, fit: "contain", radius: 0, x: p.x, y: p.y, w: p.w, h: p.h, rotation: p.rot, opacity: 1, ...anim } satisfies ImageLayer);
        media.push({ id, part });
        cuts.push({ start: el.start, end: el.end, replace: "" });
        continue;
      }
      if (next.name !== "p:sp") continue;
      // A shape or text box: its box (its own, else its placeholder's on the layout or master).
      const ph = placeholderOf(xml);
      const layoutShape = ph ? matchingPlaceholder(parts.layout, ph) : null;
      const masterShape = ph ? matchingPlaceholder(parts.master, ph) : null;
      const own = boxIn(xml.match(/<p:spPr\b[\s\S]*?<\/p:spPr>|<p:spPr\b[^>]*\/>/)?.[0] ?? "");
      const raw = own ?? (layoutShape && boxIn(layoutShape)) ?? (masterShape && boxIn(masterShape));
      if (!raw) continue;
      const box = toPage(place(raw));
      // A drawn shape (not a text box or placeholder): its style's fill and text colour, its words centred.
      const geom = xml.match(/<a:prstGeom\b[^>]*prst="(\w+)"/)?.[1];
      const spPr = xml.match(/<p:spPr\b[\s\S]*?<\/p:spPr>/)?.[0] ?? "";
      const style = xml.match(/<p:style\b[\s\S]*?<\/p:style>/)?.[0] ?? "";
      const textBox = /<p:cNvSpPr\b[^>]*txBox="1"/.test(xml);
      const drawn = !ph && !textBox && !!geom;
      const styleFill = (name: string) => {
        const ref = element(style, name);
        return ref ? colourIn(style.slice(ref.start, ref.end), ctx.theme) : null;
      };
      const fill = /<a:noFill\/>/.test(spPr.replace(/<a:ln\b[\s\S]*?<\/a:ln>/g, "")) ? null : (solidFill(spPr, ctx.theme) ?? (drawn ? styleFill("a:fillRef") : null));
      const text = textLayer(xml, box, { ...ctx, layoutShape, masterShape, masterStyle: styleFor(ph), ...(drawn && { shapeText: { color: styleFill("a:fontRef"), center: true } }) }, `${id}t`);
      // A plain shape (a filled rectangle or ellipse): a layer of its own. Others stay in the slide's picture.
      if (drawn && fill && (geom === "rect" || geom === "roundRect" || geom === "ellipse")) {
        layers.push({ id, type: "shape", shape: geom === "ellipse" ? "ellipse" : "rect", fill, stroke: "transparent", strokeWidth: 0, radius: geom === "roundRect" ? Math.min(box.w, box.h) * 0.16 : 0, x: box.x, y: box.y, w: box.w, h: box.h, rotation: box.rot, opacity: 1, ...anim } satisfies ShapeLayer);
        if (text) layers.push(withPicture({ ...text, ...anim }, box, spid));
        cuts.push({ start: el.start, end: el.end, replace: "" });
        continue;
      }
      if (text) {
        layers.push(withPicture({ ...text, ...anim }, box, spid));
        cuts.push({ start: el.start, end: el.end, replace: withoutWords(xml) });
      }
    }
  };
  const open = element(slideXml, "p:grpSpPr", tree.start);
  walk(open ? open.end : tree.start + tree.open.length, tree.end, asIs);

  let xml = slideXml;
  for (const c of cuts.sort((a, b) => b.start - a.start)) xml = xml.slice(0, c.start) + c.replace + xml.slice(c.end);
  return { layers, words, xml, media };
}

/**
 * The colours text boxes are drawn in on the words-by-box page, one each, as
 * far apart as can be (and from white, the page): which pixels are whose.
 */
export const WORD_COLOURS = Array.from({ length: 36 }, (_, i) => {
  // Round the colour wheel by the golden angle, at two depths.
  const h = (i * 137.508) % 360;
  const v = i % 2 ? 0.62 : 0.88;
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * (v - v * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return [f(5), f(3), f(1)].map((c) => c.toString(16).padStart(2, "0")).join("").toUpperCase();
});

/** A text box's words all in one flat colour (no outline, no shadow): its colour on the words-by-box page. */
function inColour(shape: string, colour: string): string {
  const fill = `<a:solidFill><a:srgbClr val="${colour}"/></a:solidFill>`;
  return shape.replace(/<a:(r|fld)\b([^>]*)>([\s\S]*?)<\/a:\1>/g, (_w, tag: string, attrs: string, inner: string) => {
    const rPr = inner.match(/<a:rPr\b[^>]*\/>|<a:rPr\b[^>]*>[\s\S]*?<\/a:rPr>/);
    let props: string;
    if (!rPr) props = `<a:rPr>${fill}</a:rPr>`;
    else if (rPr[0].endsWith("/>")) props = `${rPr[0].slice(0, -2)}>${fill}</a:rPr>`;
    else
      props = rPr[0]
        .replace(/<a:(solidFill|gradFill|pattFill|blipFill|effectLst|effectDag|highlight)\b[\s\S]*?<\/a:\1>|<a:(noFill|grpFill)\/>|<a:ln\b[\s\S]*?<\/a:ln>|<a:ln\b[^>]*\/>/g, "")
        .replace(/(<a:rPr\b[^>]*>)/, `$1${fill}`);
    return `<a:${tag}${attrs}>${rPr ? inner.replace(rPr[0], props) : props + inner}</a:${tag}>`;
  });
}

/** A shape with nothing drawn but its words: no fill, no line, no shadow. */
function wordsOnlyShape(shape: string): string {
  const pr = element(shape, "p:spPr");
  const bare = "<a:noFill/><a:ln><a:noFill/></a:ln><a:effectLst/>";
  if (!pr) return shape;
  if (pr.open.endsWith("/>")) return shape.slice(0, pr.start) + `<p:spPr>${bare}</p:spPr>` + shape.slice(pr.end);
  let body = shape.slice(pr.start + pr.open.length, pr.end - "</p:spPr>".length);
  body = body
    .replace(/<a:ln\b[\s\S]*?<\/a:ln>|<a:ln\b[^>]*\/>/g, "")
    .replace(/<a:(solidFill|gradFill|blipFill|pattFill|effectLst|effectDag)\b[\s\S]*?<\/a:\1>|<a:(noFill|grpFill|effectLst)\/>/g, "");
  // After its place and geometry (the order PowerPoint needs).
  const geom = body.match(/<a:(prstGeom|custGeom)\b[\s\S]*?<\/a:\1>|<a:prstGeom\b[^>]*\/>/);
  const xfrm = body.match(/<a:xfrm\b[\s\S]*?<\/a:xfrm>/);
  const after = geom ? body.indexOf(geom[0]) + geom[0].length : xfrm ? body.indexOf(xfrm[0]) + xfrm[0].length : 0;
  body = body.slice(0, after) + bare + body.slice(after);
  return shape.slice(0, pr.start) + pr.open + body + "</p:spPr>" + shape.slice(pr.end);
}

/**
 * The slide with only these text boxes' words, on a plain colour (black, or
 * white): no background picture, none of the master's shapes. The words on
 * black and on white together give their see-through picture, whatever the
 * converter does with an empty background.
 */
export function wordsOnlySlide(slideXml: string, keep: Map<string, number>, on: "000000" | "FFFFFF", byBox = false): string {
  const tree = element(slideXml, "p:spTree");
  if (!tree) return slideXml;
  const cuts: { start: number; end: number; replace: string }[] = [];
  for (const name of ["p:sp", "p:pic", "p:graphicFrame", "p:cxnSp"]) {
    for (const el of elements(slideXml.slice(tree.start, tree.end), name)) {
      const start = tree.start + el.start;
      const end = tree.start + el.end;
      const shape = slideXml.slice(start, end);
      const spid = shape.match(/<p:cNvPr\b[^>]*\sid="(\d+)"/)?.[1] ?? "";
      const key = keep.get(spid);
      cuts.push({ start, end, replace: name === "p:sp" && key !== undefined ? (byBox ? inColour(wordsOnlyShape(shape), WORD_COLOURS[key]) : wordsOnlyShape(shape)) : "" });
    }
  }
  let xml = slideXml;
  for (const c of cuts.sort((a, b) => b.start - a.start)) xml = xml.slice(0, c.start) + c.replace + xml.slice(c.end);
  // No background, and none of the layout's or master's own shapes.
  xml = xml.replace(/<p:bg>[\s\S]*?<\/p:bg>/, "").replace(/<p:cSld\b[^>]*>/, (open) => `${open}<p:bg><p:bgPr><a:solidFill><a:srgbClr val="${on}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>`);
  xml = xml.replace(/<p:sld\b([^>]*)>/, (open, attrs: string) => (/showMasterSp=/.test(attrs) ? open.replace(/showMasterSp="[^"]*"/, 'showMasterSp="0"') : `<p:sld${attrs} showMasterSp="0">`));
  return xml;
}

// ---- The whole file ---------------------------------------------------------------

/** Reads a PowerPoint as editable pages, and the file for their pictures. */
export function editablePptx(bytes: Uint8Array): EditablePptx {
  const zip = unzipSync(bytes);
  const presPart = "ppt/presentation.xml";
  if (!zip[presPart]) throw new Error("Not a PowerPoint file.");
  let pres = strFromU8(zip[presPart]);
  const size = pres.match(/<p:sldSz\b[^>]*cx="(\d+)"[^>]*cy="(\d+)"/);
  const cx = Number(size?.[1] ?? 12192000);
  const cy = Number(size?.[2] ?? 6858000);
  // The slide fitted on ReedArk's page: a 4:3 slide sits in the middle, black either side.
  const scale = Math.min(CANVAS_W / cx, CANVAS_H / cy);
  const ox = (CANVAS_W - cx * scale) / 2;
  const oy = (CANVAS_H - cy * scale) / 2;
  const toPage = (b: Box): Box => ({ x: ox + b.x * scale, y: oy + b.y * scale, w: b.w * scale, h: b.h * scale, rot: b.rot });
  const full = Math.abs(ox) < 1 && Math.abs(oy) < 1;

  const presRels = relationships(zip, presPart);
  const list = element(pres, "p:sldIdLst");
  if (!list) throw new Error("This PowerPoint has no slides.");
  const ids = elements(pres.slice(list.start, list.end), "p:sldId").map((e) => ({ tag: e.open, rid: attr(e.open, "r:id") ?? "" }));

  const slides: EditableSlide[] = [];
  const kept: string[] = [];
  const media: Record<string, Uint8Array> = {};
  /** Each slide's words-only copies (on black, then on white), added to the file after all the slides. */
  const dark: { from: string; xml: string }[] = [];
  const light: { from: string; xml: string }[] = [];
  const byBox: { from: string; xml: string }[] = [];
  let n = 0;
  for (const id of ids) {
    const rel = presRels.get(id.rid);
    if (!rel || !zip[rel.target]) continue;
    const slideXml = strFromU8(zip[rel.target]);
    const sld = element(slideXml, "p:sld");
    if (sld && attr(sld.open, "show") === "0") continue;
    n++;
    kept.push(id.tag);
    // Its layout, master and theme: where its placeholders' places and styles come from.
    const layoutPart = [...relationships(zip, rel.target).values()].find((r) => r.type.endsWith("/slideLayout"))?.target ?? null;
    const masterPart = layoutPart ? ([...relationships(zip, layoutPart).values()].find((r) => r.type.endsWith("/slideMaster"))?.target ?? null) : null;
    const themePart = masterPart ? ([...relationships(zip, masterPart).values()].find((r) => r.type.endsWith("/theme"))?.target ?? null) : null;
    const themeXml = themePart && zip[themePart] ? strFromU8(zip[themePart]) : "";
    const theme = themeColours(themeXml);
    const fonts = {
      major: themeXml.match(/<a:majorFont>\s*<a:latin\b[^>]*typeface="([^"]*)"/)?.[1] ?? "Calibri Light",
      minor: themeXml.match(/<a:minorFont>\s*<a:latin\b[^>]*typeface="([^"]*)"/)?.[1] ?? "Calibri",
    };
    const found = readShapes(
      slideXml,
      rel.target,
      zip,
      { theme, fonts, scale },
      { layout: layoutPart && zip[layoutPart] ? strFromU8(zip[layoutPart]) : null, master: masterPart && zip[masterPart] ? strFromU8(zip[masterPart]) : null },
      toPage,
      n,
    );
    zip[rel.target] = strToU8(found.xml);
    // Its words alone, on black and on white, for cutting each text box's words from (pages after all the slides).
    dark.push({ from: rel.target, xml: wordsOnlySlide(slideXml, found.words, "000000") });
    light.push({ from: rel.target, xml: wordsOnlySlide(slideXml, found.words, "FFFFFF") });
    byBox.push({ from: rel.target, xml: wordsOnlySlide(slideXml, found.words, "FFFFFF", true) });
    for (const m of found.media) media[m.part] = zip[m.part];

    const transition: Transition = transitionOf(slideXml);
    // The slide's picture: the page's background when it fills the page; else a layer, in the middle.
    const picture: ImageLayer = { id: `s${n}-page`, type: "image", src: PAGE_PICTURE, fit: "cover", radius: 0, x: ox, y: oy, w: cx * scale, h: cy * scale, rotation: 0, opacity: 1, locked: true };
    const doc: CanvasDoc = {
      v: 1,
      background: { color: "#000000", ...(full && { image: PAGE_PICTURE }), dim: 0 },
      layers: [...(full ? [] : [picture]), ...found.layers].slice(0, MAX_LAYERS),
      transition,
    };
    const notes = notesOf(zip, rel.target);
    if (notes) doc.notes = notes;
    slides.push({ title: titleOf(slideXml), notes, doc });
  }
  if (!slides.length) throw new Error("This PowerPoint has no slides to show.");

  // The file for the pictures: these slides without their words, then each one's words alone.
  let types = strFromU8(zip["[Content_Types].xml"]);
  let presRelsXml = strFromU8(zip["ppt/_rels/presentation.xml.rels"]);
  let nextSlide = Math.max(0, ...Object.keys(zip).map((k) => Number(k.match(/^ppt\/slides\/slide(\d+)\.xml$/)?.[1] ?? 0))) + 1;
  let nextRel = Math.max(0, ...[...presRelsXml.matchAll(/Id="rId(\d+)"/g)].map((m) => Number(m[1]))) + 1;
  let nextId = Math.max(255, ...ids.map((i) => Number(attr(i.tag, "id") ?? 0))) + 1;
  const list2 = [...kept];
  for (const c of [...dark, ...light, ...byBox]) {
    const part = `ppt/slides/slide${nextSlide}.xml`;
    zip[part] = strToU8(c.xml);
    // The same layout and pictures, but not the notes page (that stays the original's).
    const rels = zip[c.from.replace(/([^/]+)$/, "_rels/$1.rels")];
    if (rels) zip[`ppt/slides/_rels/slide${nextSlide}.xml.rels`] = strToU8(strFromU8(rels).replace(/<Relationship\b[^>]*Type="[^"]*\/notesSlide"[^>]*\/>/g, ""));
    types = types.replace("</Types>", `<Override PartName="/${part}" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/></Types>`);
    presRelsXml = presRelsXml.replace("</Relationships>", `<Relationship Id="rId${nextRel}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${nextSlide}.xml"/></Relationships>`);
    list2.push(`<p:sldId id="${nextId}" r:id="rId${nextRel}"/>`);
    nextSlide++;
    nextRel++;
    nextId++;
  }
  zip["[Content_Types].xml"] = strToU8(types);
  zip["ppt/_rels/presentation.xml.rels"] = strToU8(presRelsXml);
  pres = pres.slice(0, list.start) + `<p:sldIdLst>${list2.join("")}</p:sldIdLst>` + pres.slice(list.end);
  zip[presPart] = strToU8(pres);
  const out: Record<string, [Uint8Array, { level: 0 | 6 }]> = {};
  for (const [name, data] of Object.entries(zip)) out[name] = [data, { level: /\.xml$|\.rels$/.test(name) ? 6 : 0 }];
  return { bytes: zipSync(out), slides, media };
}
