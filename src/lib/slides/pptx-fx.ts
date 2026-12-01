// A PowerPoint slide's animations, read by their building blocks (not by
// name), into lib/slides/fx.ts: so every entrance, exit, emphasis and
// motion path PowerPoint has comes in, including ones never seen here.
//
// A slide's <p:timing> is a tree. Its main sequence holds one group per
// click (or, before the first click, what plays as the slide opens); in
// each, groups play With or After Previous at an offset, and in those,
// each effect (presetClass entr, exit, emph, path) holds behaviours:
//   p:set          show or hide (style.visibility), or set a property
//   p:anim         a property over time: ppt_x, ppt_y (the centre), ppt_w,
//                  ppt_h (the size), r and style.rotation (degrees),
//                  style.opacity; values or formulas ("0-#ppt_w/2": half
//                  its width off the left edge), at moments (tavLst)
//   p:animEffect   a reveal filter, in or out: fade, wipe, circle, box…
//   p:animMotion   a path, in shares of the slide (M, L, C, Z)
//   p:animRot      a turn, in 60,000ths of a degree
//   p:animScale    a size, in 1000ths of a percent
//   p:animClr      a colour change (here a brightness change: an imported
//                  shape is a drawing and can't be recoloured)
// each with its own wait and length, repeats, there-and-back and easing,
// and the effect's own repeats over all of them, and by word or letter
// (p:iterate). What starts when a shape is clicked (a trigger: an
// interactive sequence) plays on clicks of its own after the slide's main
// sequence, one per click of its shape, in the order the slide has them: a
// projector has no pointer, so Next brings them in. Videos' Play cues are
// read by mediaOf.

import { CANVAS_H, CANVAS_W } from "./canvas";
import type { Fx, FxFrame } from "./fx";

// ---- A small XML tree ----------------------------------------------------------

interface Node {
  name: string;
  attrs: Record<string, string>;
  kids: Node[];
}

const decode = (s: string) => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** Elements only (text and comments dropped): enough for a slide's timing. */
function parseXml(xml: string): Node | null {
  const root: Node = { name: "#root", attrs: {}, kids: [] };
  const stack: Node[] = [root];
  const tag = /<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>/g;
  for (const m of xml.matchAll(tag)) {
    if (!m[2]) continue;
    if (m[1]) {
      // A closing tag: back to its parent (tolerant of a stray one).
      const i = stack.map((n) => n.name).lastIndexOf(m[2]);
      if (i > 0) stack.length = i;
      continue;
    }
    const attrs: Record<string, string> = {};
    for (const a of m[3].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]] = decode(a[2] ?? a[3] ?? "");
    const node: Node = { name: m[2], attrs, kids: [] };
    stack[stack.length - 1].kids.push(node);
    if (!m[4]) stack.push(node);
  }
  return root;
}

const kid = (n: Node | undefined, name: string) => n?.kids.find((k) => k.name === name);
const kids = (n: Node | undefined, name: string) => n?.kids.filter((k) => k.name === name) ?? [];
function find(n: Node, name: string): Node | undefined {
  for (const k of n.kids) {
    if (k.name === name) return k;
    const f = find(k, name);
    if (f) return f;
  }
  return undefined;
}

/** A node's own start delay (its first numeric condition), in ms. */
function delayOf(cTn: Node | undefined): number {
  for (const c of kids(kid(cTn, "p:stCondLst"), "p:cond")) {
    const d = Number(c.attrs.delay);
    if (Number.isFinite(d)) return d;
  }
  return 0;
}

// ---- Formulas ("0-#ppt_w/2", "#ppt_x+sin(6.28*$)") -------------------------------

const FUNCS: Record<string, (...a: number[]) => number> = {
  abs: Math.abs, acos: Math.acos, asin: Math.asin, atan: Math.atan, ceil: Math.ceil, cos: Math.cos, cosh: Math.cosh,
  deg: (r) => (r * 180) / Math.PI, exp: Math.exp, floor: Math.floor, ln: Math.log, max: Math.max, min: Math.min,
  rad: (d) => (d * Math.PI) / 180, sin: Math.sin, sinh: Math.sinh, sqrt: Math.sqrt, tan: Math.tan, tanh: Math.tanh,
};

/** A PowerPoint animation formula's value, with the shape's own position and size; NaN if it can't be read. */
export function formula(src: string, vars: Record<string, number>): number {
  const tokens = src.match(/#?[A-Za-z_][\w.]*|\$|\d*\.?\d+(?:[eE][-+]?\d+)?|[-+*/^(),]/g) ?? [];
  let i = 0;
  const peek = () => tokens[i];
  const next = () => tokens[i++];
  function primary(): number {
    const t = next();
    if (t === undefined) return NaN;
    if (t === "(") {
      const v = sum();
      next();
      return v;
    }
    if (t === "-") return -power();
    if (t === "+") return power();
    if (/^\d|^\./.test(t)) return Number(t);
    if (t === "pi") return Math.PI;
    if (t === "e") return Math.E;
    if (t in vars) return vars[t];
    const f = FUNCS[t];
    if (f && peek() === "(") {
      next();
      const args = [sum()];
      while (peek() === ",") {
        next();
        args.push(sum());
      }
      next();
      return f(...args);
    }
    return NaN;
  }
  function power(): number {
    const b = primary();
    if (peek() === "^") {
      next();
      return b ** power();
    }
    return b;
  }
  function product(): number {
    let v = power();
    while (peek() === "*" || peek() === "/") v = next() === "*" ? v * power() : v / power();
    return v;
  }
  function sum(): number {
    let v = product();
    while (peek() === "+" || peek() === "-") v = next() === "+" ? v + product() : v - product();
    return v;
  }
  const v = sum();
  return i === tokens.length ? v : NaN;
}

// ---- Behaviours into keyframes ---------------------------------------------------

/** Where a shape is, in shares of the slide (its top-left and size), for formulas and paths. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A value of a behaviour: a number, or a formula with the shape's own place. */
function valueOf(v: Node | undefined, vars: Record<string, number>): number | null {
  const f = kid(v, "p:fltVal")?.attrs.val ?? kid(v, "p:intVal")?.attrs.val;
  if (f !== undefined) return Number(f);
  const s = kid(v, "p:strVal")?.attrs.val;
  if (s === undefined) return null;
  const n = formula(s, vars);
  return Number.isFinite(n) ? n : null;
}

/** A property's value as a frame: the centre and size as an offset and scale from where the shape is. */
function propFrame(attr: string, v: number, box: Box): Partial<FxFrame> | null {
  switch (attr) {
    case "ppt_x":
      return { x: (v - (box.x + box.w / 2)) * CANVAS_W };
    case "ppt_y":
      return { y: (v - (box.y + box.h / 2)) * CANVAS_H };
    case "ppt_w":
      return { sx: box.w > 0 ? v / box.w : 1 };
    case "ppt_h":
      return { sy: box.h > 0 ? v / box.h : 1 };
    case "r":
    case "style.rotation":
      return { r: v };
    case "style.opacity":
      return { o: v };
    default:
      return null;
  }
}

/** The reveal a filter draws at the start (`from`) and when done (all shown); null: a fade does it. */
function reveal(filter: string): { from: string; to: string } | null {
  const [kind, arg = ""] = filter.replace(/\)$/, "").split("(");
  const all = "inset(0% 0% 0% 0%)";
  switch (kind) {
    case "wipe":
    case "slide":
      return {
        from: /down|fromTop/i.test(arg) ? "inset(0% 0% 100% 0%)" : /up|fromBottom/i.test(arg) ? "inset(100% 0% 0% 0%)" : /left|fromRight/i.test(arg) ? "inset(0% 0% 0% 100%)" : "inset(0% 100% 0% 0%)",
        to: all,
      };
    case "barn":
      return /Horizontal/i.test(arg) ? { from: "inset(50% 0% 50% 0%)", to: all } : { from: "inset(0% 50% 0% 50%)", to: all };
    case "box":
      return { from: "inset(50% 50% 50% 50%)", to: all };
    case "circle":
    case "wheel":
    case "wedge":
      return { from: "circle(0% at 50% 50%)", to: "circle(75% at 50% 50%)" };
    case "diamond":
    case "plus":
      return { from: "polygon(50% 50%, 50% 50%, 50% 50%, 50% 50%)", to: "polygon(50% -50%, 150% 50%, 50% 150%, -50% 50%)" };
    default:
      // Fade, dissolve, blinds, strips, checkerboard, random bars: a fade.
      return null;
  }
}

/** A path's points along its way (in shares of the slide, from where the shape starts), about `n` of them. */
export function pathPoints(path: string, n = 24): [number, number][] {
  const parts = path.match(/[A-Za-z]|-?\d*\.?\d+(?:[eE][-+]?\d+)?/g) ?? [];
  const segs: ((t: number) => [number, number])[] = [];
  const line = (a: [number, number], b: [number, number]) => (t: number): [number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  let at: [number, number] = [0, 0];
  let start: [number, number] = [0, 0];
  let cmd = "M";
  let i = 0;
  const read = () => Number(parts[i++]);
  while (i < parts.length) {
    if (/[A-Za-z]/.test(parts[i])) cmd = parts[i++].toUpperCase();
    if (cmd === "E") break;
    if (cmd === "Z") {
      segs.push(line(at, start));
      at = start;
      cmd = "M";
      continue;
    }
    // A command with its numbers missing: the path ends here.
    if (i >= parts.length || /[A-Za-z]/.test(parts[i])) continue;
    if (cmd === "M") {
      at = start = [read(), read()];
      cmd = "L";
    } else if (cmd === "L") {
      const to: [number, number] = [read(), read()];
      segs.push(line(at, to));
      at = to;
    } else if (cmd === "C") {
      const p0 = at;
      const p1: [number, number] = [read(), read()];
      const p2: [number, number] = [read(), read()];
      const p3: [number, number] = [read(), read()];
      segs.push((t) => {
        const u = 1 - t;
        return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]];
      });
      at = p3;
    } else {
      // A command not drawn here: its numbers skipped.
      i++;
    }
  }
  if (!segs.length) return [];
  const each = Math.max(1, Math.floor(n / segs.length));
  const out: [number, number][] = [segs[0](0)];
  for (const seg of segs) for (let k = 1; k <= each; k++) out.push(seg(k / each));
  return out.slice(0, 40);
}

const spread = (frames: Omit<FxFrame, "t">[]): FxFrame[] => frames.map((f, i) => ({ t: frames.length > 1 ? i / (frames.length - 1) : 1, ...f }));

/** The attribute names a behaviour animates (text content, kept by the tree as `__text`). */
function attrNames(b: Node): string[] {
  return kids(kid(kid(b, "p:cBhvr"), "p:attrNameLst"), "p:attrName").map((a) => a.attrs.__text ?? "");
}

/** What a behaviour does, as keyframes over its own length; null for what's not seen here (media, commands). */
function framesOf(b: Node, box: Box): FxFrame[] | null {
  const vars = { "#ppt_x": box.x + box.w / 2, "#ppt_y": box.y + box.h / 2, "#ppt_w": box.w, "#ppt_h": box.h, ppt_x: box.x + box.w / 2, ppt_y: box.y + box.h / 2, ppt_w: box.w, ppt_h: box.h };
  switch (b.name) {
    case "p:set": {
      const [attr] = attrNames(b);
      const to = kid(b, "p:to");
      if (attr === "style.visibility") {
        const show = kid(to, "p:strVal")?.attrs.val === "visible" ? 1 : 0;
        return [{ t: 0, show }, { t: 1, show }];
      }
      const v = valueOf(to, vars);
      const f = v === null ? null : propFrame(attr, v, box);
      return f ? [{ t: 0, ...f }, { t: 1, ...f }] : null;
    }
    case "p:anim": {
      const [attr] = attrNames(b);
      const tavs = kids(kid(b, "p:tavLst"), "p:tav");
      if (tavs.length) {
        const frames: FxFrame[] = [];
        for (const tav of tavs) {
          const v = valueOf(kid(tav, "p:val"), vars);
          const f = v === null ? null : propFrame(attr, v, box);
          const tm = Number(tav.attrs.tm);
          if (f) frames.push({ t: Number.isFinite(tm) ? Math.min(1, Math.max(0, tm / 100000)) : frames.length ? 1 : 0, ...f });
        }
        return frames.length ? frames : null;
      }
      // from / to / by, as attributes (by: a change from where it is).
      const num = (s?: string) => (s === undefined ? null : Number.isFinite(Number(s)) ? Number(s) : formula(s, vars));
      const base = propFrame(attr, attr === "ppt_x" ? vars["#ppt_x"] : attr === "ppt_y" ? vars["#ppt_y"] : attr === "ppt_w" ? box.w : attr === "ppt_h" ? box.h : attr === "style.opacity" ? 1 : 0, box);
      const from = num(b.attrs.from);
      const to = num(b.attrs.to);
      const by = num(b.attrs.by);
      const a = from !== null && Number.isFinite(from) ? propFrame(attr, from, box) : base;
      const z = to !== null && Number.isFinite(to) ? propFrame(attr, to, box) : by !== null && Number.isFinite(by) && attr in { r: 1, "style.rotation": 1 } ? { r: by } : base;
      return a && z ? spread([a, z]) : null;
    }
    case "p:animEffect": {
      const out = b.attrs.transition === "out";
      const r = reveal(b.attrs.filter ?? "fade");
      const frames: FxFrame[] = r ? [{ t: 0, clip: r.from }, { t: 1, clip: r.to }] : [{ t: 0, o: 0 }, { t: 1, o: 1 }];
      return out ? frames.map((f, i) => ({ ...frames[frames.length - 1 - i], t: f.t })) : frames;
    }
    case "p:animMotion": {
      const pts = pathPoints(b.attrs.path ?? "");
      if (pts.length < 2) return null;
      return pts.map(([px, py], i) => ({ t: i / (pts.length - 1), x: px * CANVAS_W, y: py * CANVAS_H }));
    }
    case "p:animRot": {
      const deg = (s?: string) => (s === undefined || !Number.isFinite(Number(s)) ? null : Number(s) / 60000);
      const by = deg(b.attrs.by);
      const from = deg(b.attrs.from) ?? 0;
      const to = deg(b.attrs.to) ?? (by !== null ? from + by : null);
      return to === null ? null : [{ t: 0, r: from }, { t: 1, r: to }];
    }
    case "p:animScale": {
      const pct = (n?: Node) => (n && Number.isFinite(Number(n.attrs.x)) ? { sx: Number(n.attrs.x) / 100000, sy: Number(n.attrs.y ?? n.attrs.x) / 100000 } : null);
      const from = pct(kid(b, "p:from")) ?? { sx: 1, sy: 1 };
      const by = pct(kid(b, "p:by"));
      const to = pct(kid(b, "p:to")) ?? (by ? { sx: from.sx * by.sx, sy: from.sy * by.sy } : null);
      return to ? [{ t: 0, ...from }, { t: 1, ...to }] : null;
    }
    case "p:animClr":
      // A colour change on a drawing: a gentle brightening, as near as it can be.
      return [{ t: 0, b: 1 }, { t: 1, b: 1.25 }];
    default:
      return null;
  }
}

/** PowerPoint's repeat count (1000ths, or "indefinite") as times; 0: until the next slide. */
const repeats = (s?: string) => (s === "indefinite" ? 0 : s && Number.isFinite(Number(s)) ? Math.max(1, Math.round(Number(s) / 1000)) : 1);
const easeOf = (n: Node | undefined): Fx["ease"] => {
  const a = Number(n?.attrs.accel ?? 0) > 0;
  const d = Number(n?.attrs.decel ?? 0) > 0;
  return a && d ? "inOut" : a ? "in" : d ? "out" : undefined;
};

/** A slide's animations by shape (spid), as fx; `boxOf`: where each shape is, in shares of the slide. */
export function fxOf(slideXml: string, boxOf: (spid: string) => Box | null): Map<string, Fx[]> {
  const out = new Map<string, Fx[]>();
  const timingAt = slideXml.indexOf("<p:timing");
  if (timingAt < 0) return out;
  const end = slideXml.indexOf("</p:timing>", timingAt);
  // Attribute names are text inside <p:attrName>: kept on the node as __text.
  const xml = slideXml.slice(timingAt, end < 0 ? undefined : end + 11).replace(/<p:attrName>([^<]*)<\/p:attrName>/g, (_m, t: string) => `<p:attrName __text="${t.trim()}"/>`);
  const tree = parseXml(xml);
  if (!tree) return out;
  for (const { ctn, click } of clickGroups(tree)) walk(ctn, 0, click, out, boxOf);
  return out;
}

/**
 * The slide's groups with the click each plays on: the main sequence's (a
 * click starts one, unless it plays by itself: then it's part of the click
 * before, or the slide's start), then each trigger's, a click for each time
 * its shape would be clicked.
 */
function clickGroups(tree: Node): { ctn: Node | undefined; click: number }[] {
  const out: { ctn: Node | undefined; click: number }[] = [];
  let click = 0;
  const seqCtn = findCtn(tree, "mainSeq");
  for (const group of kids(kid(seqCtn, "p:childTnLst"), "p:par")) {
    const ctn = kid(group, "p:cTn");
    if (ctn && hasClickEffect(ctn)) click++;
    out.push({ ctn, click });
  }
  for (const seq of findAll(tree, (n) => n.name === "p:cTn" && n.attrs.nodeType === "interactiveSeq")) {
    for (const group of kids(kid(seq, "p:childTnLst"), "p:par")) {
      click++;
      out.push({ ctn: kid(group, "p:cTn"), click });
    }
  }
  return out;
}

function findAll(n: Node, test: (n: Node) => boolean, found: Node[] = []): Node[] {
  if (test(n)) found.push(n);
  for (const k of n.kids) findAll(k, test, found);
  return found;
}

/** How a video (or sound) on the slide plays: on which click and after how long, looped, without its sound. */
export interface MediaPlay {
  play: number;
  at: number;
  loops: boolean;
  muted: boolean;
}

/**
 * A slide's videos, by shape (spid): when each starts (its Play cue in the
 * click sequence; one with none plays as the slide goes up) and how (its
 * media node: "Loop until stopped", muted).
 */
export function mediaOf(slideXml: string): Map<string, MediaPlay> {
  const out = new Map<string, MediaPlay>();
  const timingAt = slideXml.indexOf("<p:timing");
  if (timingAt < 0) return out;
  const end = slideXml.indexOf("</p:timing>", timingAt);
  const tree = parseXml(slideXml.slice(timingAt, end < 0 ? undefined : end + 11));
  if (!tree) return out;
  const play = (spid: string) => out.get(spid) ?? { play: 0, at: 0, loops: false, muted: false };
  // Each media node: its loop and sound.
  const nodes = (n: Node) => {
    if (n.name === "p:cMediaNode") {
      const spid = find(n, "p:spTgt")?.attrs.spid;
      if (spid) out.set(spid, { ...play(spid), loops: kid(n, "p:cTn")?.attrs.repeatCount === "indefinite", muted: n.attrs.mute === "1" || n.attrs.mute === "true" });
    }
    n.kids.forEach(nodes);
  };
  nodes(tree);
  // Its Play cue: the click it's in (a trigger's after the main sequence's), and its wait there.
  const cues = (ctn: Node | undefined, base: number) => {
    for (const child of kid(ctn, "p:childTnLst")?.kids ?? []) {
      const c = kid(child, "p:cTn");
      if (!c) continue;
      const at = base + delayOf(c);
      if (c.attrs.presetClass === "mediacall") {
        const cmd = find(c, "p:cmd");
        const spid = cmd && find(cmd, "p:spTgt")?.attrs.spid;
        if (spid && /^play/i.test(cmd.attrs.cmd ?? "")) out.set(spid, { ...play(spid), play: click, at });
      } else cues(c, at);
    }
  };
  let click = 0;
  for (const g of clickGroups(tree)) {
    click = g.click;
    cues(g.ctn, 0);
  }
  return out;
}

function findCtn(n: Node, nodeType: string): Node | undefined {
  if (n.name === "p:cTn" && n.attrs.nodeType === nodeType) return n;
  for (const k of n.kids) {
    const f = findCtn(k, nodeType);
    if (f) return f;
  }
  return undefined;
}
function hasClickEffect(n: Node): boolean {
  if (n.name === "p:cTn" && n.attrs.nodeType === "clickEffect") return true;
  return n.kids.some(hasClickEffect);
}

/** Through a group (its own wait added), to its effects. */
function walk(ctn: Node | undefined, base: number, click: number, out: Map<string, Fx[]>, boxOf: (spid: string) => Box | null) {
  if (!ctn) return;
  for (const child of ctn.kids.find((k) => k.name === "p:childTnLst")?.kids ?? []) {
    if (child.name !== "p:par" && child.name !== "p:seq") continue;
    const c = kid(child, "p:cTn");
    if (!c) continue;
    const at = base + delayOf(c);
    if (c.attrs.presetClass) effect(c, at, click, out, boxOf);
    else walk(c, at, click, out, boxOf);
  }
}

/** One effect's behaviours, as fx on the shapes (or paragraphs) they name. */
function effect(ctn: Node, at: number, click: number, out: Map<string, Fx[]>, boxOf: (spid: string) => Box | null) {
  if (ctn.attrs.presetClass === "mediacall" || ctn.attrs.presetClass === "verb") return;
  const behaviours = (kid(ctn, "p:childTnLst")?.kids ?? []).filter((b) => b.name.startsWith("p:anim") || b.name === "p:set");
  const timed = behaviours.map((b) => {
    const c = kid(kid(b, "p:cBhvr"), "p:cTn");
    const dur = Number(c?.attrs.dur);
    return { b, c, wait: delayOf(c), dur: Number.isFinite(dur) && dur > 0 ? dur : 1 };
  });
  const period = Math.max(1, ...timed.map((x) => x.wait + x.dur));
  // By word or letter: each starts a share of the effect's length (or a time) after the one before.
  const iterate = kid(ctn, "p:iterate");
  const unit = iterate?.attrs.type === "wd" ? "word" : iterate?.attrs.type === "lt" ? "letter" : null;
  const gapPct = Number(kid(iterate, "p:tmPct")?.attrs.val);
  const gapAbs = Number(kid(iterate, "p:tmAbs")?.attrs.val);
  const by: Fx["by"] = unit ? { unit, gap: Number.isFinite(gapAbs) ? gapAbs : Number.isFinite(gapPct) ? (period * gapPct) / 100_000 : period / 10 } : undefined;
  const repeatAll = repeats(ctn.attrs.repeatCount);
  const backAll = ctn.attrs.autoRev === "1" || ctn.attrs.autoRev === "true";
  // The effect itself repeats (or goes there and back): all of its behaviours together, over its whole length.
  const asOne = repeatAll !== 1 || backAll;
  for (const { b, c, wait, dur } of timed) {
    const target = find(b, "p:spTgt");
    const spid = target?.attrs.spid;
    if (!spid) continue;
    const box = boxOf(spid);
    if (!box) continue;
    const own = framesOf(b, box);
    if (!own) continue;
    const range = find(target, "p:pRg");
    const p: [number, number] | undefined = range && Number.isFinite(Number(range.attrs.st)) ? [Number(range.attrs.st), Number(range.attrs.end ?? range.attrs.st)] : undefined;
    const hold = (c?.attrs.fill ?? ctn.attrs.fill) !== "remove";
    let fx: Fx;
    if (asOne) {
      // Its frames placed in the effect's own time. Before its start it does nothing (as in PowerPoint: what
      // else acts on the shape shows through; a hide at the end of a repeated exit mustn't hide it all along,
      // Hope Centre's fireworks, 2026-12-01); after its end, as it ended.
      const s = wait / period;
      const e = (wait + dur) / period;
      const frames = own.map((f) => ({ ...f, t: s + (e - s) * f.t }));
      if (e < 1) frames.push({ ...own[own.length - 1], t: 1 });
      fx = { click, at, dur: period, repeat: repeatAll, hold, frames };
      if (backAll) fx.back = true;
    } else {
      fx = { click, at: at + wait, dur, repeat: repeats(c?.attrs.repeatCount), hold, frames: own };
      if (c?.attrs.autoRev === "1" || c?.attrs.autoRev === "true") fx.back = true;
    }
    const ease = easeOf(c) ?? easeOf(ctn);
    if (ease) fx.ease = ease;
    if (p) fx.p = p;
    if (by) fx.by = by;
    out.set(spid, [...(out.get(spid) ?? []), fx]);
  }
}
