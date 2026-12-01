// Animations as PowerPoint builds them, played as they were designed:
// every entrance, exit, emphasis and motion path, by its building blocks
// rather than by name (lib/slides/pptx-fx.ts reads them from a deck). A
// PowerPoint effect is made of a few behaviours (show or hide, move along
// a path, change a property over time, a reveal filter, turn, scale), each
// timed against the slide's clicks: on a click, with or after the one
// before, after a wait, repeated, there and back, eased. Each behaviour
// here is one Fx: when it starts, how long it takes, and what it does as
// keyframes (where the layer is, its size, turn, opacity, how much of it is
// revealed, whether it's shown). canvas-view.tsx plays them.
//
// Saved with the slide and sent to the screens, so what comes from outside
// is read through cleanFx: numbers in range, and reveals only of the shapes
// drawn here (no free CSS).

import { CANVAS_H, CANVAS_W } from "./canvas";

/** One moment of an animation: the layer's offset (page units), size, turn, opacity, brightness, reveal and visibility. */
export interface FxFrame {
  /** 0 to 1 through the animation. */
  t: number;
  x?: number;
  y?: number;
  sx?: number;
  sy?: number;
  /** Degrees, clockwise. */
  r?: number;
  /** 0 to 1. */
  o?: number;
  /** 1 as it is; 0 black, 2 twice as bright (an emphasis "colour" change, which a drawn shape can't take). */
  b?: number;
  /** How much shows (a wipe, a circle opening): see CLIP. */
  clip?: string;
  /** Shown (1) or not (0). */
  show?: 0 | 1;
}

export interface Fx {
  /** The click it starts on, from 1; 0: as the slide goes up. */
  click: number;
  /** After its click (or the slide going up), in ms. */
  at: number;
  /** In ms. */
  dur: number;
  /** Times it plays; 0: until the next slide. */
  repeat: number;
  /** There and back each time round. */
  back?: boolean;
  ease?: "in" | "out" | "inOut";
  /** Keeps its last moment afterwards (else back as before it). */
  hold: boolean;
  frames: FxFrame[];
  /** Only these paragraphs of the layer's words (from 0): PowerPoint's "by paragraph". */
  p?: [number, number];
  /** A word (or letter) at a time, each this many ms after the one before: PowerPoint's "by word", "by letter". */
  by?: { unit: "word" | "letter"; gap: number };
}

/** More than any layer needs; a pasted runaway can't fill the database. */
export const MAX_FX = 80;
const MAX_FRAMES = 40;
const MAX_CLICKS = 60;

/**
 * The reveals there are: an inset (a wipe, a box, a barn door), a circle or
 * ellipse opening, and a polygon (a diamond, a plus): percentages only.
 */
const PCT = String.raw`-?\d{1,3}(?:\.\d+)?%`;
const CLIP = new RegExp(
  String.raw`^(?:inset\(${PCT} ${PCT} ${PCT} ${PCT}\)|circle\(${PCT} at ${PCT} ${PCT}\)|ellipse\(${PCT} ${PCT} at ${PCT} ${PCT}\)|polygon\(${PCT} ${PCT}(?:, ${PCT} ${PCT}){2,15}\))$`,
);

const num = (v: unknown, lo: number, hi: number): number | undefined => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : undefined);

function cleanFrame(raw: unknown): FxFrame | null {
  const f = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  if (!f) return null;
  const t = num(f.t, 0, 1);
  if (t === undefined) return null;
  const out: FxFrame = { t };
  const x = num(f.x, -CANVAS_W * 3, CANVAS_W * 3);
  const y = num(f.y, -CANVAS_H * 3, CANVAS_H * 3);
  const sx = num(f.sx, 0, 20);
  const sy = num(f.sy, 0, 20);
  const r = num(f.r, -36_000, 36_000);
  const o = num(f.o, 0, 1);
  const b = num(f.b, 0, 3);
  if (x !== undefined) out.x = x;
  if (y !== undefined) out.y = y;
  if (sx !== undefined) out.sx = sx;
  if (sy !== undefined) out.sy = sy;
  if (r !== undefined) out.r = r;
  if (o !== undefined) out.o = o;
  if (b !== undefined) out.b = b;
  if (typeof f.clip === "string" && CLIP.test(f.clip)) out.clip = f.clip;
  if (f.show === 0 || f.show === 1) out.show = f.show;
  return out;
}

/** A layer's animations from anywhere (the database, a screen's payload): only what they may be. */
export function cleanFx(raw: unknown): Fx[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: Fx[] = [];
  for (const item of raw.slice(0, MAX_FX)) {
    const e = item && typeof item === "object" ? (item as Record<string, unknown>) : null;
    if (!e || !Array.isArray(e.frames)) continue;
    const frames = e.frames.slice(0, MAX_FRAMES).map(cleanFrame).filter((f): f is FxFrame => !!f);
    if (frames.length < 1) continue;
    const click = num(e.click, 0, MAX_CLICKS);
    const fx: Fx = {
      click: Math.round(click ?? 0),
      at: num(e.at, 0, 600_000) ?? 0,
      dur: num(e.dur, 1, 600_000) ?? 500,
      repeat: Math.round(num(e.repeat, 0, 1000) ?? 1),
      hold: e.hold !== false,
      frames,
    };
    if (e.back === true) fx.back = true;
    if (e.ease === "in" || e.ease === "out" || e.ease === "inOut") fx.ease = e.ease;
    const by = e.by && typeof e.by === "object" ? (e.by as Record<string, unknown>) : null;
    if (by && (by.unit === "word" || by.unit === "letter")) fx.by = { unit: by.unit, gap: num(by.gap, 0, 10_000) ?? 0 };
    if (Array.isArray(e.p) && e.p.length === 2 && e.p.every((n) => Number.isInteger(n) && n >= 0 && n < 500) && e.p[0] <= e.p[1]) fx.p = [e.p[0], e.p[1]];
    out.push(fx);
  }
  return out.length ? out : undefined;
}

/** The last click a layer's animations use. */
export const fxClicks = (fx: Fx[] | undefined) => (fx ?? []).reduce((n, e) => Math.max(n, e.click), 0);

/**
 * Whether the layer (or these paragraphs of it) is hidden until its
 * animations show it: its first animation to show or hide it shows it (an
 * entrance), so before that it isn't there. One whose first is a hide (an
 * exit) starts shown.
 */
export function startsHidden(fx: Fx[], p?: [number, number]): boolean {
  const mine = fx.filter((e) => (p ? e.p && e.p[0] === p[0] && e.p[1] === p[1] : !e.p) && e.frames.some((f) => f.show !== undefined));
  if (!mine.length) return false;
  const first = [...mine].sort((a, b) => a.click - b.click || a.at - b.at)[0];
  return first.frames.find((f) => f.show !== undefined)?.show === 1;
}
