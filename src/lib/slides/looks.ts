// Slides made from words: an event, something said ("Welcome home"), a list
// of names, where to give. Each is laid out here in one of four looks, as an
// ordinary designed slide (canvas.ts) that opens in the editor like any
// other. Its layers say what they hold (`role`), so its words can be read
// back (saidOf) and drawn again in another look (relook) with whatever was
// changed or added by hand kept.

import { CANVAS_W, newId, newText, type CanvasDoc, type CanvasFont, type Layer, type LayerRole, type LookKey, type MadeKind, type PageBackground, type ShapeLayer, type TextLayer, type Weight } from "./canvas";
import type { Moment } from "./moments";

export interface Account {
  label: string;
  number: string;
}

/** What a slide says. */
export type Said =
  | { kind: "event"; title: string; day: string; time: string; line: string }
  | { kind: "say"; title: string; line: string }
  | { kind: "names"; title: string; names: string[] }
  | { kind: "give"; title: string; line: string; accounts: Account[] };

/** Accounts on one slide: more are hard to read from the back. */
export const MAX_ACCOUNTS = 4;
/** Names on one slide. */
export const MAX_NAMES = 10;

interface Look {
  name: string;
  background: PageBackground;
  ink: string;
  soft: string;
  hot: string;
  font: CanvasFont;
  weight: Weight;
  track: number;
  /** The look's own drawing, behind the words. */
  art: () => ShapeLayer[];
  /** How wide the words at the bottom may run (clear of the drawing). */
  wide: number;
}

const shape = (over: Partial<ShapeLayer> & Pick<ShapeLayer, "x" | "y" | "w" | "h">): ShapeLayer => ({
  id: newId(),
  type: "shape",
  shape: "ellipse",
  rotation: 0,
  opacity: 1,
  fill: "transparent",
  stroke: "transparent",
  strokeWidth: 0,
  radius: 0,
  locked: true,
  role: "art",
  ...over,
});
const circle = (cx: number, cy: number, r: number, over: Partial<ShapeLayer>) => shape({ x: cx - r, y: cy - r, w: r * 2, h: r * 2, ...over });

export const LOOKS: Record<LookKey, Look> = {
  dawn: {
    name: "Dawn",
    background: {
      color: "#3a1440",
      dim: 0,
      gradient: {
        from: { x: 88, y: 118, w: 115, h: 120 },
        stops: [
          { color: "#ffc48a", at: 0 },
          { color: "#ee7d5b", at: 24 },
          { color: "#9a345a", at: 52 },
          { color: "#3a1440", at: 78 },
          { color: "#1c0b25", at: 100 },
        ],
      },
    },
    ink: "#fff6ea",
    soft: "#e6d3ce",
    hot: "#ffd9a8",
    font: "season",
    weight: 500,
    track: -0.025,
    art: () => [],
    wide: 1400,
  },
  linen: {
    name: "Linen",
    background: { color: "#efe7d8", dim: 0 },
    ink: "#1c2b23",
    soft: "#5f665b",
    hot: "#b14a22",
    font: "season",
    weight: 500,
    track: -0.025,
    art: () => [circle(1752, 1008, 408, { fill: "#b14a22" }), circle(1752, 1008, 288, { fill: "#d98a4e" })],
    wide: 1200,
  },
  palm: {
    name: "Palm",
    background: {
      color: "#0a2d22",
      dim: 0,
      gradient: {
        angle: 140,
        stops: [
          { color: "#0d3a2c", at: 0 },
          { color: "#072219", at: 100 },
        ],
      },
    },
    ink: "#f4f1e4",
    soft: "#aeb7a8",
    hot: "#e3c670",
    font: "sans",
    weight: 600,
    track: -0.04,
    art: () => [22, 30, 38, 46, 54, 62].map((r) => circle(1800, 48, r * 12, { stroke: "#e3c670", strokeWidth: 4, opacity: 0.45 })),
    wide: 1400,
  },
  ink: {
    name: "Ink",
    background: { color: "#0a0a0b", dim: 0 },
    ink: "#ffffff",
    soft: "#a2a2a6",
    hot: "#5b8cff",
    font: "inter",
    weight: 800,
    track: -0.04,
    art: () => [shape({ shape: "rect", x: 0, y: 0, w: 23, h: 1080, fill: "#5b8cff" })],
    wide: 1400,
  },
};

const LEFT = 125;
const TOP = 112;
const BOTTOM = 968;
const FULL = CANVAS_W - LEFT * 2;
/** Between the day and the time, in one line of words. */
const APART = "\u2003";

/** How many lines words take, about, at this size in this width. */
const linesOf = (text: string, size: number, width: number) => Math.max(1, Math.ceil((text.length * size * 0.5) / width));

/** A slide saying this, in this look. */
export function buildSlide(said: Said, look: LookKey, moment?: Moment): CanvasDoc {
  const k = LOOKS[look];
  const text = (role: LayerRole, words: string, over: Partial<TextLayer>): Layer[] =>
    words.trim() ? [newText({ role, text: words, font: k.font, weight: k.weight, color: k.ink, align: "left", valign: "top", letterSpacing: k.track, lineHeight: 1, fit: true, x: LEFT, w: FULL, ...over })] : [];
  const small = { font: "sans" as const, weight: 500 as const, color: k.soft, letterSpacing: 0, lineHeight: 1.25 };
  /** The title over its line, at the foot of the page. */
  const foot = (title: string, line: string, top: number): Layer[] => {
    const h = line.trim() ? Math.min(3, linesOf(line, 64, k.wide)) * 80 : 0;
    const end = h ? BOTTOM - h - 36 : BOTTOM;
    return [
      ...text("title", title, { y: top, h: end - top, w: k.wide, size: title.length > 18 ? 184 : 230, valign: "bottom", lineHeight: 0.98 }),
      ...text("line", line, { ...small, y: BOTTOM - h, h: Math.max(h, 80), w: k.wide, size: 64, valign: "bottom" }),
    ];
  };
  let layers: Layer[];
  if (said.kind === "event") {
    const when = [said.day.trim(), said.time.trim()].filter(Boolean).join(APART);
    const from = said.day.trim() ? said.day.trim().length : 0;
    layers = [
      ...text("when", when, { y: TOP, h: 110, size: 88, color: k.hot, letterSpacing: -0.01, lineHeight: 1.1, ...(said.time.trim() && from && { marks: [{ start: from, end: when.length, color: k.soft }] }) }),
      ...foot(said.title, said.line, 260),
    ];
  } else if (said.kind === "say") {
    layers = foot(said.title, said.line, TOP);
  } else if (said.kind === "names") {
    const names = said.names.filter((n) => n.trim()).slice(0, MAX_NAMES);
    layers = [
      ...text("title", said.title, { y: TOP, h: 110, size: 88, color: k.hot, letterSpacing: -0.01, lineHeight: 1.1 }),
      ...text("names", names.join("\n"), { y: 260, h: BOTTOM - 260, w: k.wide, size: 176, valign: "bottom", lineHeight: 1.08 }),
    ];
  } else {
    const accounts = said.accounts.filter((a) => a.number.trim()).slice(0, MAX_ACCOUNTS);
    const rows = Math.ceil(accounts.length / 2);
    const each = (k.wide === 1400 ? FULL : k.wide) / 2 - 45;
    const size = rows > 1 ? 96 : 116;
    layers = [
      ...text("title", said.title, { y: TOP, h: 200, w: k.wide, size: rows > 1 ? 150 : 184, lineHeight: 0.98 }),
      ...text("line", said.line, { ...small, y: TOP + (rows > 1 ? 172 : 212), h: 84, w: k.wide, size: 62 }),
      ...accounts.flatMap((a, i) => {
        // Two across; the only one, or a last odd one, has the width to itself.
        const y = BOTTOM - (rows - Math.floor(i / 2)) * 226 + 26;
        const place = { x: LEFT + (i % 2) * (each + 90), w: accounts.length === 1 ? k.wide : each };
        return [
          ...text(`label${i + 1}` as LayerRole, a.label, { ...small, ...place, y, h: 68, size: 54 }),
          ...text(`number${i + 1}` as LayerRole, a.number, { ...place, y: y + 70, h: 130, size, color: k.hot, letterSpacing: 0 }),
        ];
      }),
    ];
  }
  return { v: 1, background: structuredClone(k.background), layers: [...k.art(), ...layers], made: { kind: said.kind, look, ...(moment && { moment }) } };
}

/** The words of a slide made here, as they are now (changed by hand or not). Null: it wasn't made here. */
export function saidOf(doc: CanvasDoc): Said | null {
  if (!doc.made) return null;
  const words = (role: LayerRole) => {
    const l = doc.layers.find((x) => x.role === role && x.type === "text") as TextLayer | undefined;
    return l?.text.trim() ?? "";
  };
  const kind: MadeKind = doc.made.kind;
  if (kind === "names") return { kind, title: words("title"), names: words("names").split("\n").map((n) => n.trim()).filter(Boolean) };
  if (kind === "say") return { kind, title: words("title"), line: words("line") };
  if (kind === "give")
    return {
      kind,
      title: words("title"),
      line: words("line"),
      accounts: ([1, 2, 3, 4] as const).map((n) => ({ label: words(`label${n}`), number: words(`number${n}`) })).filter((a) => a.number),
    };
  const [day = "", ...time] = words("when").split(APART);
  // Only a time on it: it was written with no day.
  const onlyTime = !time.length && /^\d{1,2}(:\d\d)?\s*(?:[–-].*)?[ap]m$/i.test(day);
  return { kind, title: words("title"), line: words("line"), day: onlyTime ? "" : day.trim(), time: onlyTime ? day : time.join(" ").trim() };
}

/** Layers the church put on it itself: kept when it's drawn again. */
function ownLayers(doc: CanvasDoc): Layer[] {
  const seen = new Set<string>();
  return doc.layers.filter((l) => {
    if (l.role === "art") return false;
    if (!l.role || seen.has(l.role)) return true;
    seen.add(l.role);
    return false;
  });
}

/** The same slide saying something else, or in another look. Its picture, notes, and anything added by hand stay. */
export function redraw(doc: CanvasDoc, change: { said?: Said; look?: LookKey }): CanvasDoc {
  const said = change.said ?? saidOf(doc);
  if (!doc.made || !said) return doc;
  const fresh = buildSlide(said, change.look ?? doc.made.look, doc.made.moment);
  return {
    ...doc,
    background: doc.background.image ? { ...doc.background, color: fresh.background.color, gradient: fresh.background.gradient } : fresh.background,
    layers: [...fresh.layers, ...ownLayers(doc).map((l) => ({ ...l, role: undefined }))],
    made: fresh.made,
  };
}

/** Its name in lists. */
export const saidTitle = (s: Said) => s.title.trim().slice(0, 120) || (s.kind === "names" ? "Names" : "Slide");

/** Whether there's anything to put up. */
export const saysSomething = (s: Said) => !!s.title.trim() && (s.kind !== "give" || s.accounts.some((a) => a.number.trim())) && (s.kind !== "names" || s.names.some((n) => n.trim()));
