// Where things sit on a slide's page, for the editor (canvas-editor.tsx):
// what's under the pointer, the gaps round something being moved, settling
// at even gaps, and a free space for something new.

import { boundsOf, CANVAS_H, CANVAS_W, SNAP, type CanvasDoc, type Layer } from "./canvas";

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The box round a layer as it's drawn, turned or not. */
export function drawnBox(l: Pick<Layer, "x" | "y" | "w" | "h" | "rotation">): Box {
  if (!l.rotation) return { x: l.x, y: l.y, w: l.w, h: l.h };
  const r = (l.rotation * Math.PI) / 180;
  const w = Math.abs(l.w * Math.cos(r)) + Math.abs(l.h * Math.sin(r));
  const h = Math.abs(l.w * Math.sin(r)) + Math.abs(l.h * Math.cos(r));
  return { x: l.x + l.w / 2 - w / 2, y: l.y + l.h / 2 - h / 2, w, h };
}

/** The layers at a point of the page, the top one first. */
export function layersAt(doc: CanvasDoc, x: number, y: number): Layer[] {
  return doc.layers
    .filter((l) => {
      if (l.hidden) return false;
      const r = (-l.rotation * Math.PI) / 180;
      const dx = x - (l.x + l.w / 2);
      const dy = y - (l.y + l.h / 2);
      return Math.abs(dx * Math.cos(r) - dy * Math.sin(r)) <= l.w / 2 && Math.abs(dx * Math.sin(r) + dy * Math.cos(r)) <= l.h / 2;
    })
    .reverse();
}

// ── Gaps ─────────────────────────────────────────────────────────────────
// Worked out the same way across ("x") and down ("y"): each box as where it
// starts and ends that way, and where it is the other way.

type Axis = "x" | "y";
interface Span {
  from: number;
  to: number;
  /** The other way: across it for a gap down the page, and so on. */
  a: number;
  b: number;
}
const span = (o: Box, axis: Axis): Span => (axis === "x" ? { from: o.x, to: o.x + o.w, a: o.y, b: o.y + o.h } : { from: o.y, to: o.y + o.h, a: o.x, b: o.x + o.w });
const beside = (p: Span, q: Span) => p.a < q.b && p.b > q.a;
/** The nearest of the others before it (or after it) in its own row or column. */
const before = (s: Span, others: Span[], slack = 0) => others.filter((o) => beside(o, s) && o.to <= s.from + slack).sort((p, q) => q.to - p.to)[0] as Span | undefined;
const after = (s: Span, others: Span[], slack = 0) => others.filter((o) => beside(o, s) && o.from >= s.to - slack).sort((p, q) => p.from - q.from)[0] as Span | undefined;

/** An empty stretch of the page beside something: from, to (the way it runs), and where it is the other way. */
export interface Gap {
  axis: Axis;
  from: number;
  to: number;
  at: number;
  /** The same as another gap in its row or column. */
  even: boolean;
}

/** The gaps round a box: to its nearest neighbour each way, or to the page's edge. */
export function gapsOf(box: Box, others: Box[]): Gap[] {
  return (["x", "y"] as const).flatMap((axis) => {
    const s = span(box, axis);
    const all = others.map((o) => span(o, axis));
    const end = axis === "x" ? CANVAS_W : CANVAS_H;
    const middle = (p: Span, q: Span) => (Math.max(p.a, q.a) + Math.min(p.b, q.b)) / 2;
    const out: Omit<Gap, "even">[] = [];
    const add = (from: number, to: number, at: number) => to - from >= 1 && out.push({ axis, from, to, at });
    const prev = before(s, all);
    const next = after(s, all);
    add(prev ? prev.to : 0, s.from, prev ? middle(prev, s) : (s.a + s.b) / 2);
    add(s.to, next ? next.from : end, next ? middle(next, s) : (s.a + s.b) / 2);
    const own = out.length;
    // A neighbour's own gap, shown only when it's the same.
    const prev2 = prev && before(prev, all);
    const next2 = next && after(next, all);
    if (prev && prev2) add(prev2.to, prev.from, middle(prev2, prev));
    if (next && next2) add(next.to, next2.from, middle(next, next2));
    const same = (g: Omit<Gap, "even">) => out.some((o) => o !== g && Math.abs(o.to - o.from - (g.to - g.from)) <= 1);
    return out.map((g) => ({ ...g, even: same(g) })).filter((g, i) => i < own || g.even);
  });
}

/**
 * Where a moving box settles so its gaps come out even: midway between its
 * two neighbours, or as far from one as that one is from the next. Null when
 * nowhere near.
 */
export function evenSnap(box: Box, others: Box[], axis: Axis): number | null {
  const s = span(box, axis);
  const size = s.to - s.from;
  const all = others.map((o) => span(o, axis));
  const prev = before(s, all, SNAP);
  const next = after(s, all, SNAP);
  const spots: number[] = [];
  if (prev && next && next.from - prev.to > size) spots.push((prev.to + next.from - size) / 2);
  const prev2 = prev && before(prev, all);
  if (prev && prev2 && prev.from > prev2.to) spots.push(prev.to + prev.from - prev2.to);
  const next2 = next && after(next, all);
  if (next && next2 && next2.from > next.to) spots.push(next.from - (next2.from - next.to) - size);
  const near = spots.filter((at) => Math.abs(at - s.from) <= SNAP).sort((p, q) => Math.abs(p - s.from) - Math.abs(q - s.from));
  return near.length ? near[0] : null;
}

// ── A free space ─────────────────────────────────────────────────────────

/** Covering this much of the page or more, a layer is its background: things go on top of it. */
const BACKDROP = 0.6;
/** Room kept round something new, and from the page's edges. */
const ROOM = 24;

/**
 * Something new (or several, placed together), moved to the nearest free
 * space to where it would go, and made smaller when it must be to fit. On a
 * full page it goes where it would, a step off anything already right there.
 */
export function placeNew<T extends Layer>(doc: CanvasDoc, layers: T[]): T[] {
  const taken = doc.layers.filter((l) => !l.hidden && l.w * l.h < CANVAS_W * CANVAS_H * BACKDROP).map(drawnBox);
  if (!taken.length || !layers.length) return layers;
  const b = boundsOf(layers);
  const free = (x: number, y: number, w: number, h: number) => !taken.some((o) => x < o.x + o.w + ROOM && x + w + ROOM > o.x && y < o.y + o.h + ROOM && y + h + ROOM > o.y);
  for (const k of [1, 0.75, 0.5]) {
    const w = b.w * k;
    const h = b.h * k;
    const wantX = b.x + (b.w - w) / 2;
    const wantY = b.y + (b.h - h) / 2;
    let best: { x: number; y: number; cost: number } | null = null;
    const spot = (x: number, y: number) => {
      // Straight above or below where it would go, before off to a side.
      const cost = Math.abs(x - wantX) * 2 + Math.abs(y - wantY);
      if ((!best || cost < best.cost) && free(x, y, w, h)) best = { x, y, cost };
    };
    if (free(wantX, wantY, w, h)) best = { x: wantX, y: wantY, cost: 0 };
    else
      for (let y = ROOM * 2; y + h <= CANVAS_H - ROOM * 2; y += 20) {
        spot(wantX, y);
        for (let x = ROOM * 2; x + w <= CANVAS_W - ROOM * 2; x += 40) spot(x, y);
      }
    if (!best) continue;
    const { x, y } = best as { x: number; y: number };
    return layers.map((l) => ({
      ...l,
      x: Math.round(x + (l.x - b.x) * k),
      y: Math.round(y + (l.y - b.y) * k),
      w: Math.round(l.w * k),
      h: Math.round(l.h * k),
      ...(k < 1 && (l.type === "text" || l.type === "countdown") && { size: Math.max(8, Math.round(l.size * k)) }),
    }));
  }
  return stepOff(doc, layers);
}

/** Moved down and right until it isn't exactly over something of the same size: so a copy shows. */
export function stepOff<T extends Layer>(doc: CanvasDoc, layers: T[]): T[] {
  const same = (by: number) => layers.some((l) => doc.layers.some((o) => !o.hidden && o.x === l.x + by && o.y === l.y + by && o.w === l.w && o.h === l.h));
  let by = 0;
  while (by < 800 && same(by)) by += 40;
  return by ? layers.map((l) => ({ ...l, x: l.x + by, y: l.y + by })) : layers;
}
