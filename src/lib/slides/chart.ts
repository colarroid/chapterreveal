// A chart on a designed page (lib/slides/canvas.ts ChartLayer): a church's
// figures (giving towards a building fund, attendance, a vote) as columns,
// bars, a line, a pie or doughnut, or progress towards a goal. Edited as a
// small table of labels and numbers; drawn here as plain shapes in the
// layer's own page units (an SVG on every screen: components/canvas-view.tsx),
// so it's sharp at any size and the same on the projector, vMix and OBS.

export const CHART_KINDS = ["column", "bar", "line", "pie", "doughnut", "progress"] as const;
export type ChartKind = (typeof CHART_KINDS)[number];

/** At most this many figures: a chart on a screen is read from the back of a room. */
export const MAX_POINTS = 12;

export interface ChartPoint {
  label: string;
  value: number;
}

/** A chart's settings (the layer's, without its place on the page). */
export interface ChartSpec {
  kind: ChartKind;
  /** "progress": the first is the amount so far, the second the goal. */
  points: ChartPoint[];
  title: string;
  /** The words' colour. */
  color: string;
  /** The columns', bars' or slices' colours, in turn. */
  palette: string[];
  /** CSS font family for the words. */
  family: string;
  /** The numbers written on the chart. */
  showValues: boolean;
  /** Before and after each number: "₦", "$", "%", " people". */
  prefix: string;
  suffix: string;
}

/** The church's green first, then colours that stay apart on a projector. */
export const CHART_PALETTE = ["#1ed760", "#4f8cff", "#ffb020", "#ff5c7a", "#a66bff", "#2dd4bf", "#f97316", "#e5e7eb"];

export type ChartShape =
  | { k: "rect"; x: number; y: number; w: number; h: number; fill: string; r?: number; opacity?: number }
  | { k: "path"; d: string; fill?: string; stroke?: string; sw?: number }
  | { k: "circle"; cx: number; cy: number; r: number; fill: string }
  | { k: "line"; x1: number; y1: number; x2: number; y2: number; stroke: string; sw: number; opacity?: number }
  | { k: "text"; x: number; y: number; text: string; size: number; anchor: "start" | "middle" | "end"; color: string; weight: number; opacity?: number };

/** A number as it's written on the chart: grouped thousands, the church's prefix and suffix. */
export function formatValue(n: number, prefix = "", suffix = ""): string {
  const abs = Math.abs(n);
  const digits = abs !== 0 && abs < 10 && !Number.isInteger(n) ? 1 : 0;
  return `${n < 0 ? "-" : ""}${prefix}${abs.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: 0 })}${suffix}`;
}

/** A round top for an axis, at or above `max`, close enough that the tallest figure fills the chart. */
export function niceMax(max: number): number {
  if (!(max > 0)) return 1;
  const power = 10 ** Math.floor(Math.log10(max));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * power >= max - 1e-9) return Number((m * power).toPrecision(6));
  return 10 * power;
}

const colourAt = (s: ChartSpec, i: number) => (s.palette.length ? s.palette[i % s.palette.length] : CHART_PALETTE[i % CHART_PALETTE.length]);

/** A slice of a pie (or ring) as a path, angles in radians from 12 o'clock, clockwise. */
function slice(cx: number, cy: number, r: number, inner: number, a0: number, a1: number): string {
  // A whole circle as one slice: two halves (an arc can't start and end at the same point).
  if (a1 - a0 >= Math.PI * 2 - 1e-6) return `${slice(cx, cy, r, inner, a0, a0 + Math.PI)} ${slice(cx, cy, r, inner, a0 + Math.PI, a1)}`;
  const pt = (rad: number, a: number) => `${(cx + rad * Math.sin(a)).toFixed(1)} ${(cy - rad * Math.cos(a)).toFixed(1)}`;
  const big = a1 - a0 > Math.PI ? 1 : 0;
  if (inner <= 0) return `M ${cx.toFixed(1)} ${cy.toFixed(1)} L ${pt(r, a0)} A ${r} ${r} 0 ${big} 1 ${pt(r, a1)} Z`;
  return `M ${pt(r, a0)} A ${r} ${r} 0 ${big} 1 ${pt(r, a1)} L ${pt(inner, a1)} A ${inner} ${inner} 0 ${big} 0 ${pt(inner, a0)} Z`;
}

/** The chart in a box `w` × `h` (page units), as shapes to draw in order. */
export function drawChart(s: ChartSpec, w: number, h: number): ChartShape[] {
  const out: ChartShape[] = [];
  const pts = s.points.slice(0, MAX_POINTS);
  // Sizes follow the box, within what reads on a screen.
  const label = Math.max(16, Math.min(56, h * 0.05, w * 0.03));
  const titleSize = Math.max(24, Math.min(84, h * 0.09));
  let top = 0;
  if (s.title.trim()) {
    out.push({ k: "text", x: w / 2, y: titleSize * 0.95, text: s.title.trim(), size: titleSize, anchor: "middle", color: s.color, weight: 800 });
    top = titleSize * 1.5;
  }
  const value = (n: number) => formatValue(n, s.prefix, s.suffix);
  const areaH = h - top;
  if (!pts.length || areaH <= label * 2) return out;

  if (s.kind === "progress") {
    const got = Math.max(0, pts[0]?.value ?? 0);
    const goal = Math.max(0, pts[1]?.value ?? 0);
    const share = goal > 0 ? Math.min(1, got / goal) : 0;
    const barH = Math.min(areaH * 0.32, label * 2.4);
    const y = top + (areaH - barH) / 2;
    out.push({ k: "rect", x: 0, y, w, h: barH, fill: s.color, r: barH / 2, opacity: 0.15 });
    if (share > 0) out.push({ k: "rect", x: 0, y, w: Math.max(barH, w * share), h: barH, fill: colourAt(s, 0), r: barH / 2 });
    const big = label * 1.5;
    out.push({ k: "text", x: 0, y: y - big * 0.55, text: `${pts[0]?.label ? `${pts[0].label} ` : ""}${value(got)}`, size: big, anchor: "start", color: s.color, weight: 800 });
    out.push({ k: "text", x: w, y: y - big * 0.55, text: `${Math.round(share * 100)}%`, size: big, anchor: "end", color: s.color, weight: 800 });
    if (goal > 0) out.push({ k: "text", x: w, y: y + barH + label * 1.5, text: `${pts[1]?.label || "Goal"} ${value(goal)}`, size: label, anchor: "end", color: s.color, weight: 600, opacity: 0.8 });
    return out;
  }

  if (s.kind === "pie" || s.kind === "doughnut") {
    const total = pts.reduce((n, p) => n + Math.max(0, p.value), 0);
    // The circle on the left, its key on the right.
    const r = Math.min(areaH, w * 0.55) / 2 - 4;
    const cx = r + 4;
    const cy = top + areaH / 2;
    let a = 0;
    pts.forEach((p, i) => {
      const part = total > 0 ? Math.max(0, p.value) / total : 0;
      if (part <= 0) return;
      const a1 = a + part * Math.PI * 2;
      out.push({ k: "path", d: slice(cx, cy, r, s.kind === "doughnut" ? r * 0.58 : 0, a, a1), fill: colourAt(s, i) });
      a = a1;
    });
    if (s.kind === "doughnut" && s.showValues) out.push({ k: "text", x: cx, y: cy + label * 0.6, text: value(total), size: label * 1.6, anchor: "middle", color: s.color, weight: 800 });
    const keyX = cx + r + Math.max(label * 2, w * 0.05);
    const row = Math.min(label * 1.9, areaH / pts.length);
    const keyTop = cy - (row * pts.length) / 2;
    // Each its share; and its figure too when that says more (an amount, or figures that aren't shares of 100).
    const figures = s.showValues && (!!s.prefix || !!s.suffix || Math.abs(total - 100) > 0.5);
    pts.forEach((p, i) => {
      const y = keyTop + row * i + row / 2;
      out.push({ k: "rect", x: keyX, y: y - label * 0.45, w: label * 0.9, h: label * 0.9, fill: colourAt(s, i), r: label * 0.2 });
      const pct = total > 0 ? `${Math.round((Math.max(0, p.value) / total) * 100)}%` : "";
      out.push({ k: "text", x: keyX + label * 1.5, y: y + label * 0.35, text: [p.label, figures ? value(p.value) : "", pct].filter(Boolean).join("  ·  "), size: label, anchor: "start", color: s.color, weight: 600 });
    });
    return out;
  }

  const max = niceMax(Math.max(0, ...pts.map((p) => p.value)));
  const valueSize = label * 0.95;

  if (s.kind === "bar") {
    // Labels on the left, bars across, numbers at their ends.
    const labelW = Math.min(w * 0.3, Math.max(...pts.map((p) => p.label.length)) * label * 0.55 + label);
    const valueW = s.showValues ? Math.max(...pts.map((p) => value(p.value).length)) * valueSize * 0.6 + label * 0.6 : 0;
    const x0 = labelW;
    const span = Math.max(1, w - labelW - valueW);
    const slot = areaH / pts.length;
    const barH = Math.min(slot * 0.62, label * 2.2);
    pts.forEach((p, i) => {
      const cy = top + slot * i + slot / 2;
      const bw = Math.max(0, (p.value / max) * span);
      out.push({ k: "text", x: labelW - label * 0.6, y: cy + label * 0.35, text: p.label, size: label, anchor: "end", color: s.color, weight: 600 });
      out.push({ k: "rect", x: x0, y: cy - barH / 2, w: bw, h: barH, fill: colourAt(s, i), r: Math.min(barH / 4, 12) });
      if (s.showValues) out.push({ k: "text", x: x0 + bw + label * 0.4, y: cy + valueSize * 0.35, text: value(p.value), size: valueSize, anchor: "start", color: s.color, weight: 700 });
    });
    return out;
  }

  // Columns and line: labels under, the axis rising from zero.
  const labelsH = label * 1.8;
  const headroom = s.showValues ? valueSize * 1.6 : label * 0.5;
  const y0 = top + areaH - labelsH;
  const span = Math.max(1, y0 - top - headroom);
  const slot = w / pts.length;
  // Faint lines at quarters, so the eye can read across.
  for (let q = 1; q <= 4; q++) {
    const y = y0 - (span * q) / 4;
    out.push({ k: "line", x1: 0, y1: y, x2: w, y2: y, stroke: s.color, sw: 2, opacity: 0.12 });
  }
  out.push({ k: "line", x1: 0, y1: y0, x2: w, y2: y0, stroke: s.color, sw: 3, opacity: 0.35 });
  const at = (p: ChartPoint, i: number) => ({ x: slot * i + slot / 2, y: y0 - (Math.max(0, p.value) / max) * span });
  pts.forEach((p, i) => out.push({ k: "text", x: slot * i + slot / 2, y: y0 + label * 1.3, text: p.label, size: label, anchor: "middle", color: s.color, weight: 600 }));
  if (s.kind === "column") {
    const bw = Math.min(slot * 0.62, label * 5);
    pts.forEach((p, i) => {
      const { x, y } = at(p, i);
      out.push({ k: "rect", x: x - bw / 2, y, w: bw, h: y0 - y, fill: colourAt(s, i), r: Math.min(bw / 6, 12) });
      if (s.showValues) out.push({ k: "text", x, y: y - valueSize * 0.5, text: value(p.value), size: valueSize, anchor: "middle", color: s.color, weight: 700 });
    });
    return out;
  }
  // A line through the points, a dot on each.
  const line = pts.map((p, i) => at(p, i));
  const sw = Math.max(4, label * 0.22);
  out.push({ k: "path", d: line.map((p, i) => `${i ? "L" : "M"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" "), stroke: colourAt(s, 0), sw });
  line.forEach((p, i) => {
    out.push({ k: "circle", cx: p.x, cy: p.y, r: sw * 1.6, fill: colourAt(s, 0) });
    if (s.showValues) out.push({ k: "text", x: p.x, y: p.y - valueSize * 0.9, text: value(pts[i].value), size: valueSize, anchor: "middle", color: s.color, weight: 700 });
  });
  return out;
}
