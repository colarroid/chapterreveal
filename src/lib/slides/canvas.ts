// A canvas slide: a page the church designs itself, with text, pictures and
// shapes placed freely on it, each a layer. The page is always 1920 × 1080:
// every position and size is in those units, and each screen scales the page
// to its own size, so a layer is in the same place on the editor, the
// preview, the projector, vMix and OBS.
//
// Saved in slides.canvas (migration 0088), and sent to the screens with the
// slide. What arrives from outside (the database, a screen's payload) goes
// through parseCanvas, which keeps only what it knows: numbers in range,
// plain colours, and pictures from this app's own storage.

import { CHART_KINDS, CHART_PALETTE, MAX_POINTS, type ChartKind, type ChartPoint } from "./chart";
import { QR_STYLES, qrUrl, type QrStyle } from "./qr";
import { cleanFx, fxClicks, type Fx } from "./fx";

export const CANVAS_W = 1920;
export const CANVAS_H = 1080;
/** More than any slide needs; a pasted runaway can't fill the database. */
export const MAX_LAYERS = 60;
const MAX_TEXT = 2000;
/** The smallest a shrink-to-fit text box's words get: a share of their size (TextLayer.fit). */
export const FIT_MIN = 0.3;

/** The faces a text layer can use (lib/display/theme.ts FONTS). */
export const CANVAS_FONTS = ["inter", "serif", "sans", "bold", "elegant", "tall", "classic", "script", "display", "season"] as const;
export type CanvasFont = (typeof CANVAS_FONTS)[number];
export const WEIGHTS = [400, 500, 600, 700, 800] as const;
export type Weight = (typeof WEIGHTS)[number];

interface Base {
  id: string;
  /** Top-left corner, and size, in page units (1920 × 1080). */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Degrees, clockwise, about the layer's centre. */
  rotation: number;
  /** 0 to 1. */
  opacity: number;
  /** Can't be selected on the page (still in the layer list). */
  locked?: boolean;
  /** Not drawn, anywhere. */
  hidden?: boolean;
  /** Grouped with the other layers that have the same: selected and moved together. */
  group?: string;
  /** Comes onto the screen on a click, after the page is up (a build, as in PowerPoint). */
  build?: LayerBuild;
  /** Goes from the screen on this click (at once). */
  leave?: number;
  /** Comes in by itself as the page goes up, after a moment (PowerPoint's With or After Previous on opening). */
  intro?: LayerIntro;
  /** Moves the whole time the page is up: turning, or gliding there and back (an imported deck's moving background). */
  loop?: LayerLoop;
  /**
   * Its animations as PowerPoint designed them (lib/slides/fx.ts): every
   * entrance, exit, emphasis and path, by click, wait and length. An
   * imported layer's; it then has no build, leave, intro or loop.
   */
  fx?: Fx[];
}

/** A layer coming in by itself as the page goes up: how, after how long, and how long it takes. */
export interface LayerIntro {
  effect: BuildEffect;
  from?: BuildFrom;
  /** From the page going up, in ms. */
  delay: number;
  /** In ms. */
  ms: number;
}

/**
 * A layer moving the whole time its page is up (PowerPoint's Spin and motion
 * paths, repeated until the next slide): turning about its centre, or
 * gliding to a point and back. Played on the screens and in the console's
 * preview; the editor and thumbnails show it still, where it was placed.
 */
export interface LayerLoop {
  /** A full turn every this many seconds; -1 turns anticlockwise. */
  spin?: { seconds: number; dir: 1 | -1 };
  /** To this far away (page units) in this many seconds, and back if `back` (else it starts again). */
  glide?: { dx: number; dy: number; seconds: number; back: boolean };
}

/**
 * How a layer comes in during the slide. The page goes up with what has no
 * build; each click (Next, in the console) brings in what's set for it,
 * then the next slide. A text layer can come in a paragraph at a time.
 */
export const BUILD_EFFECTS = ["appear", "fade", "fly", "zoom", "wipe"] as const;
export type BuildEffect = (typeof BUILD_EFFECTS)[number];
export const BUILD_FROM = ["bottom", "top", "left", "right"] as const;
export type BuildFrom = (typeof BUILD_FROM)[number];
export interface LayerBuild {
  effect: BuildEffect;
  /** The click it comes in on, from 1. */
  step: number;
  /** "fly": the side it comes from. */
  from?: BuildFrom;
  /** A text layer: its first paragraph on `step`, each one after on the next click. */
  paragraphs?: boolean;
  /**
   * An imported element's paragraphs, as PowerPoint built them: each one's
   * click counted from `step` (0 comes in on `step`), or -1: there from the start.
   */
  lines?: number[];
}
/** More clicks than any slide has. */
export const MAX_STEPS = 60;
/** How long a layer takes to come in. */
export const BUILD_MS = 500;

export interface TextLayer extends Base {
  type: "text";
  text: string;
  font: CanvasFont;
  /** Page units: 64 is 64 px on a 1920-wide screen. */
  size: number;
  weight: Weight;
  color: string;
  align: "left" | "center" | "right";
  /** Where the words sit in their box, top to bottom. */
  valign: "top" | "middle" | "bottom";
  lineHeight: number;
  /** Space between letters, as a share of the size (0.3 for spaced capitals). */
  letterSpacing: number;
  italic: boolean;
  uppercase: boolean;
  shadow: boolean;
  /** Some of the words styled apart from the rest: bold, a colour… (text layers). */
  marks?: TextMark[];
  /**
   * Shrink to fit: words that don't fit the box get smaller until they do
   * (to FIT_MIN of their size), and grow back as they're cut. A template's
   * prayer, say, replaced by a longer one (components/canvas-view.tsx FitWords).
   */
  fit?: boolean;
  /**
   * The words as they were designed (an imported PowerPoint's, in its own
   * font): a picture drawn instead of `text` until the words are edited
   * (then they're text, in `font`). Its place is a share of the layer's box,
   * so it moves and resizes with the layer.
   */
  picture?: WordsPicture;
}

export interface WordsPicture {
  src: string;
  /** Its box, as shares of the layer's: left, top, width, height. */
  dx: number;
  dy: number;
  dw: number;
  dh: number;
  /** The words' font is one ReedArk has: editing keeps it (else they change to the layer's `font`, after a warning). */
  same?: boolean;
  /** Cloudinary's name for the picture, to delete it with the slide. */
  public_id?: string;
  /**
   * Just imported: the slide's words pages, on black (`dark`), on white
   * (`src`) and by box (`ids`, this box's colour `key`), until the import
   * makes this box's see-through picture from them (lib/slides/word-pictures.ts).
   * Until then the words are drawn as text.
   */
  dark?: string;
  ids?: string;
  key?: number;
}

/**
 * Words styled apart from the rest of their layer, from `start` up to (not
 * including) `end`, as places in the layer's text. Unset: as the layer is.
 */
export interface TextMark {
  start: number;
  end: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  color?: string;
  /** Page units, like the layer's size. */
  size?: number;
}
/** The styles a mark can set. */
export type MarkStyle = Omit<TextMark, "start" | "end">;
export const MAX_MARKS = 200;

/**
 * How a picture sits in its box (or on the page): filling it and cropping
 * (cover), all of it inside (contain), stretched to the box (stretch),
 * repeated at its own size (tile), or once at its own size, centred (actual).
 * "Its own size" is its pixels as page units: a 1920-wide picture spans the page.
 */
export const FITS = ["cover", "contain", "stretch", "tile", "actual"] as const;
export type Fit = (typeof FITS)[number];

export interface ImageLayer extends Base {
  type: "image";
  src: string;
  /** Cloudinary's name for the file, to delete it with the slide. */
  public_id?: string;
  fit: Fit;
  /** Corner rounding, page units. */
  radius: number;
}

export interface ShapeLayer extends Base {
  type: "shape";
  shape: "rect" | "ellipse";
  fill: string;
  stroke: string;
  strokeWidth: number;
  radius: number;
}

/**
 * A video on the page (one a PowerPoint brought with it): never uploaded.
 * It's kept on the computer that imported it, in the browser, and played
 * there from that copy (lib/slides/device-video.ts); elsewhere its first
 * frame shows until its file is chosen there.
 */
export interface VideoLayer extends Base {
  type: "video";
  /** Its file's fingerprint (device-video.ts), to find this computer's copy. */
  key: string;
  /** The file's name and size, to say which file it is. */
  name: string;
  size: number;
  /** Its first frame (uploaded: a picture), shown until it plays, on a computer without it, and in thumbnails. */
  poster?: string;
  /** Cloudinary's name for that picture, to delete it with the slide. */
  public_id?: string;
  /** The click it starts on (0: as the page goes up); after it, in ms. */
  play: number;
  at: number;
  /** Starts again at its end (PowerPoint's "Loop until stopped"). */
  loops: boolean;
  muted: boolean;
}

/**
 * A countdown on the page: the time left, counting down live (lib/slides/timer.ts):
 * to a time of day ("at"), or for some minutes from when it goes up ("in"). It
 * takes a text layer's look. `until` is the exact instant, set by the console
 * as the slide goes to the screen, so every screen counts to the same moment.
 */
export interface CountdownLayer extends Omit<TextLayer, "type" | "text"> {
  type: "countdown";
  mode: "at" | "in";
  /** "09:00", for "at". */
  time: string;
  /** For "in". */
  minutes: number;
  /** Shown once it reaches zero ("Welcome!"); empty keeps 0:00. */
  after: string;
  until?: number;
}

/**
 * An element of an imported presentation (lib/slides/pptx-import.ts), kept
 * exactly as it was drawn: a text box, a shape, a group. Its drawing is
 * HTML at the size it was drawn (`nw` × `nh` pixels), scaled to the layer's
 * box on every screen, and only ever shown cleaned (lib/slides/clean-html.ts):
 * no scripts, no links out, pictures and fonts only from this app's storage.
 * When it has words, they can be edited in place, in its own fonts.
 */
export interface HtmlLayer extends Base {
  type: "html";
  html: string;
  nw: number;
  nh: number;
  /** It has words (editable in place). */
  words?: boolean;
  /** Cloudinary's names for the pictures in it, to delete them with the slide. */
  files?: string[];
  /**
   * Its words in a font no screen can be sure to have (not in the file, not
   * on Google Fonts, no look-alike): a picture of it as the importing
   * computer drew it, shown instead until its words or size are changed.
   */
  picture?: { src: string; public_id?: string };
}

/** An imported element's drawing with every font size times `k` (the editor's text size buttons). */
export function scaleFontSizes(html: string, k: number): string {
  return html.replace(/font-size\s*:\s*([\d.]+)(px|pt|em|rem)/gi, (_w, n: string, unit: string) => `font-size: ${Math.max(1, Math.round(Number(n) * k * 100) / 100)}${unit}`);
}

/**
 * A chart (lib/slides/chart.ts): the church's figures as columns, bars, a
 * line, a pie or doughnut, or progress towards a goal, edited as a small
 * table and drawn sharp at any size.
 */
export interface ChartLayer extends Base {
  type: "chart";
  kind: ChartKind;
  points: ChartPoint[];
  title: string;
  font: CanvasFont;
  /** The words' colour. */
  color: string;
  /** The columns', bars' or slices' colours, in turn. */
  palette: string[];
  showValues: boolean;
  prefix: string;
  suffix: string;
}

/** A QR code (lib/slides/qr.ts): drawn from its link, so it's sharp at any size and the link can change. */
export interface QrLayer extends Base {
  type: "qr";
  /** The web address it opens (qrUrl). */
  url: string;
  style: QrStyle;
  color: string;
  background: string;
  /** Corner rounding of its background, page units. */
  radius: number;
  /** A picture in the middle. `public_id`: Cloudinary's name for it, to delete it with the slide. */
  logo?: { src: string; public_id?: string };
}

/** A font an imported presentation brought with it, kept in this app's storage and loaded by every screen. */
export interface DeckFont {
  /** The name its layers use (rdkf-…). */
  family: string;
  src: string;
  weight: number;
  style: "normal" | "italic";
}

export type Layer = TextLayer | ImageLayer | ShapeLayer | CountdownLayer | HtmlLayer | ChartLayer | VideoLayer | QrLayer;

/** How a page comes onto the screen: the effect, and how quickly. */
export const TRANSITIONS = ["none", "fade", "push", "zoom", "wipe"] as const;
export type TransitionEffect = (typeof TRANSITIONS)[number];
export const SPEEDS = { fast: 300, medium: 600, slow: 1000 } as const;
export type TransitionSpeed = keyof typeof SPEEDS;
export interface Transition {
  effect: TransitionEffect;
  speed: TransitionSpeed;
}
/** A page with no transition of its own fades in quickly (0.3 s): slower read as lag on the screens. */
export const DEFAULT_TRANSITION: Transition = { effect: "fade", speed: "fast" };

/** Colours running into each other: along an angle, or out from a point (shares of the page). */
export interface PageGradient {
  /** Degrees (CSS), for one along an angle. */
  angle?: number;
  /** Where it's centred, and how far it reaches across and down, in percent, for one from a point. */
  from?: { x: number; y: number; w: number; h: number };
  stops: { color: string; at: number }[];
}

/** The page behind its layers: a colour, and maybe a picture with its effects. */
export interface PageBackground {
  color: string;
  /** Drawn instead of the colour (which a screen that doesn't know it shows). */
  gradient?: PageGradient;
  image?: string;
  public_id?: string;
  /** How the picture covers the page (cover when not set). */
  fit?: Fit;
  /** The picture enlarged (or shrunk) about its centre: 1 is as fitted. */
  scale?: number;
  /** Blur, page pixels. */
  blur?: number;
  /** A colour laid over the picture (black when not set), as strong as `dim`. */
  overlay?: string;
  /** How strong the overlay is: 0 none, 1 solid. */
  dim: number;
}

export interface CanvasDoc {
  v: 1;
  background: PageBackground;
  /** Bottom to top: the last is drawn over the rest. */
  layers: Layer[];
  /** How it comes onto the screen (DEFAULT_TRANSITION when not set). */
  transition?: Transition;
  /** For whoever presents it: shown in the console, never on a screen. */
  notes?: string;
  /** The fonts its imported layers use (an imported presentation's own). */
  fonts?: DeckFont[];
}

/** The most a slide's speaker notes hold. */
export const MAX_NOTES = 5000;

// ── Reading safely ───────────────────────────────────────────────────────

const HEX = /^#[0-9a-f]{6}$/i;
/** #rrggbb, or "transparent" (a shape with no fill or no border). */
const colour = (v: unknown, fallback: string) => (typeof v === "string" && (HEX.test(v) || v === "transparent") ? v.toLowerCase() : fallback);
const num = (v: unknown, lo: number, hi: number, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback);
const pick = <T extends string | number>(v: unknown, from: readonly T[], fallback: T): T => (from.includes(v as T) ? (v as T) : fallback);
const ID = /^[\w-]{1,40}$/;

/** A fresh layer id. */
export const newId = () => Math.random().toString(36).slice(2, 10);

function base(o: Record<string, unknown>): Base {
  return {
    id: typeof o.id === "string" && ID.test(o.id) ? o.id : newId(),
    // A layer may hang off the page's edge, but not be lost far outside it.
    x: num(o.x, -CANVAS_W, CANVAS_W * 2, 0),
    y: num(o.y, -CANVAS_H, CANVAS_H * 2, 0),
    w: num(o.w, 4, CANVAS_W * 3, 400),
    h: num(o.h, 4, CANVAS_H * 3, 200),
    rotation: num(o.rotation, -360, 360, 0),
    opacity: num(o.opacity, 0, 1, 1),
    ...(o.locked === true && { locked: true }),
    ...(o.hidden === true && { hidden: true }),
    ...(typeof o.group === "string" && ID.test(o.group) && { group: o.group }),
    ...cleanBuild(o.build),
    ...(typeof o.leave === "number" && Number.isInteger(o.leave) && o.leave >= 1 && o.leave <= MAX_STEPS && { leave: o.leave }),
    ...cleanIntro(o.intro),
    ...cleanLoop(o.loop),
    ...(() => {
      const fx = cleanFx(o.fx);
      return fx ? { fx } : {};
    })(),
  };
}

/** A layer's own entrance from anywhere: only what it may be. */
function cleanIntro(raw: unknown): { intro?: LayerIntro } {
  const b = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  if (!b) return {};
  const effect = pick(b.effect, BUILD_EFFECTS, "fade");
  return { intro: { effect, ...(effect === "fly" && { from: pick(b.from, BUILD_FROM, "bottom") }), delay: num(b.delay, 0, 60_000, 0), ms: num(b.ms, 0, 20_000, BUILD_MS) } };
}

/** A layer's movement from anywhere: only what it may be (at most one turn a second, a glide within twice the page). */
function cleanLoop(raw: unknown): { loop?: LayerLoop } {
  const b = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  if (!b) return {};
  const spin = b.spin && typeof b.spin === "object" ? (b.spin as Record<string, unknown>) : null;
  const glide = b.glide && typeof b.glide === "object" ? (b.glide as Record<string, unknown>) : null;
  const loop: LayerLoop = {
    ...(spin && typeof spin.seconds === "number" && { spin: { seconds: num(spin.seconds, 1, 3600, 40), dir: spin.dir === -1 ? (-1 as const) : (1 as const) } }),
    ...(glide &&
      typeof glide.seconds === "number" && {
        glide: { dx: num(glide.dx, -CANVAS_W * 2, CANVAS_W * 2, 0), dy: num(glide.dy, -CANVAS_H * 2, CANVAS_H * 2, 0), seconds: num(glide.seconds, 0.2, 3600, 3), back: glide.back !== false },
      }),
  };
  return loop.spin || loop.glide ? { loop } : {};
}

/** A layer's build from anywhere: only what it may be. */
function cleanBuild(raw: unknown): { build?: LayerBuild } {
  const b = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  if (!b || typeof b.step !== "number" || !Number.isInteger(b.step) || b.step < 1 || b.step > MAX_STEPS) return {};
  const effect = pick(b.effect, BUILD_EFFECTS, "fade");
  return {
    build: {
      effect,
      step: b.step,
      ...(effect === "fly" && { from: pick(b.from, BUILD_FROM, "bottom") }),
      ...(b.paragraphs === true && { paragraphs: true }),
      ...(b.paragraphs === true &&
        Array.isArray(b.lines) &&
        b.lines.length > 0 &&
        b.lines.length <= MAX_LINES &&
        b.lines.every((n) => Number.isInteger(n) && n >= -1 && n < MAX_STEPS) && { lines: (b.lines as number[]).map((n) => Math.min(n, MAX_STEPS - (b.step as number))) }),
    },
  };
}
/** The most paragraphs an imported element's builds name. */
const MAX_LINES = 200;

// ── Builds: what's on the screen at each click ───────────────────────────

/** A text layer's paragraphs (its lines), as they're drawn. */
export const paragraphsOf = (text: string) => text.split("\n");

/** The click a paragraph of a layer comes in on (0: it's there from the start). */
export function paragraphStep(l: Layer, i: number): number {
  if (!l.build) return 0;
  if (l.build.lines) {
    const d = l.build.lines[i];
    return d === undefined || d < 0 ? 0 : l.build.step + d;
  }
  return l.build.step + (l.build.paragraphs && l.type === "text" ? i : 0);
}

/** The first click anything of a layer is on screen at (0: from the start). */
const firstStep = (b: LayerBuild) => (b.lines ? (b.lines.some((d) => d < 0) ? 0 : b.step + Math.min(...b.lines)) : b.step);

/** The last click a layer's builds take. */
function lastStep(l: Layer): number {
  if (l.hidden) return 0;
  const inAt = !l.build ? 0 : l.build.lines ? l.build.step + Math.max(0, ...l.build.lines) : paragraphStep(l, l.type === "text" && l.build.paragraphs ? paragraphsOf(l.text).length - 1 : 0);
  return Math.max(inAt, l.leave ?? 0, fxClicks(l.fx), l.type === "video" ? l.play : 0);
}

/** How many clicks the page's builds take (0: none, the page shows all at once). */
export const pageSteps = (doc: CanvasDoc) => doc.layers.reduce((n, l) => Math.max(n, lastStep(l)), 0);

/** Whether a layer is on the screen after `step` clicks (any paragraph of it). */
export const shownAt = (l: Layer, step: number) => (!l.build || step >= firstStep(l.build)) && !(l.leave && step >= l.leave);

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** A text layer's look (font, size, colour…), shared by countdowns. */
function textLook(o: Record<string, unknown>) {
  return {
    font: pick(o.font, CANVAS_FONTS, "inter"),
    size: num(o.size, 8, 600, 64),
    weight: pick(o.weight, WEIGHTS, 700),
    color: colour(o.color, "#ffffff"),
    align: pick(o.align, ["left", "center", "right"] as const, "center"),
    valign: pick(o.valign, ["top", "middle", "bottom"] as const, "middle"),
    lineHeight: num(o.lineHeight, 0.7, 3, 1.2),
    letterSpacing: num(o.letterSpacing, -0.1, 1, 0),
    italic: o.italic === true,
    uppercase: o.uppercase === true,
    shadow: o.shadow === true,
  };
}

/** A text's marks from anywhere: in range, at most MAX_MARKS, only what each may set. */
function cleanMarks(raw: unknown, length: number): TextMark[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: TextMark[] = [];
  for (const m of raw.slice(0, MAX_MARKS)) {
    if (!m || typeof m !== "object") continue;
    const o = m as Record<string, unknown>;
    const start = typeof o.start === "number" ? Math.max(0, Math.floor(o.start)) : -1;
    const end = typeof o.end === "number" ? Math.min(length, Math.floor(o.end)) : -1;
    if (start < 0 || end <= start) continue;
    const style: MarkStyle = {
      ...(typeof o.bold === "boolean" && { bold: o.bold }),
      ...(typeof o.italic === "boolean" && { italic: o.italic }),
      ...(typeof o.underline === "boolean" && { underline: o.underline }),
      ...(typeof o.color === "string" && HEX.test(o.color) && { color: o.color.toLowerCase() }),
      ...(typeof o.size === "number" && Number.isFinite(o.size) && { size: Math.min(600, Math.max(8, o.size)) }),
    };
    if (Object.keys(style).length) out.push({ start, end, ...style });
  }
  return out.length ? out : undefined;
}

// ── Styled words ─────────────────────────────────────────────────────────

/** Each character's own style, from the marks (the later mark wins where two overlap). */
function perCharacter(length: number, marks: TextMark[] | undefined): MarkStyle[] {
  const out: MarkStyle[] = Array.from({ length }, () => ({}));
  for (const m of marks ?? []) for (let i = Math.max(0, m.start); i < Math.min(length, m.end); i++) out[i] = { ...out[i], ...Object.fromEntries(Object.entries(m).filter(([k]) => k !== "start" && k !== "end")) };
  return out;
}

const sameStyle = (a: MarkStyle, b: MarkStyle) => a.bold === b.bold && a.italic === b.italic && a.underline === b.underline && a.color === b.color && a.size === b.size;

/** Characters' styles back into as few marks as there can be. */
function toMarks(styles: MarkStyle[]): TextMark[] | undefined {
  const out: TextMark[] = [];
  for (let i = 0; i < styles.length; ) {
    let j = i + 1;
    while (j < styles.length && sameStyle(styles[j], styles[i])) j++;
    const s = Object.fromEntries(Object.entries(styles[i]).filter(([, v]) => v !== undefined)) as MarkStyle;
    if (Object.keys(s).length) out.push({ start: i, end: j, ...s });
    i = j;
  }
  return out.length ? out.slice(0, MAX_MARKS) : undefined;
}

/** A text as runs of the same style, in order: what's drawn. */
export function styledRuns(text: string, marks: TextMark[] | undefined, from = 0, to = text.length): { text: string; style: MarkStyle }[] {
  if (!marks?.length) return [{ text: text.slice(from, to), style: {} }];
  const styles = perCharacter(text.length, marks);
  const out: { text: string; style: MarkStyle }[] = [];
  for (let i = from; i < to; ) {
    let j = i + 1;
    while (j < to && sameStyle(styles[j], styles[i])) j++;
    out.push({ text: text.slice(i, j), style: styles[i] });
    i = j;
  }
  return out;
}

/**
 * Styles some of the words: `style` set on them (a value of undefined takes
 * that style off them). "clear": everything off them.
 */
export function markWords(text: string, marks: TextMark[] | undefined, start: number, end: number, style: Partial<MarkStyle> | "clear"): TextMark[] | undefined {
  const styles = perCharacter(text.length, marks);
  for (let i = Math.max(0, start); i < Math.min(text.length, end); i++) styles[i] = style === "clear" ? {} : { ...styles[i], ...style };
  return toMarks(styles);
}

/**
 * The marks of a text that's been changed: words typed into a styled stretch
 * take its style, and everything after the change moves with it.
 */
export function rebaseMarks(before: string, after: string, marks: TextMark[] | undefined): TextMark[] | undefined {
  if (!marks?.length || before === after) return marks;
  let head = 0;
  while (head < before.length && head < after.length && before[head] === after[head]) head++;
  let tail = 0;
  while (tail < before.length - head && tail < after.length - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
  const oldStyles = perCharacter(before.length, marks);
  // What was typed takes the style of the character before it (or after, at the very start).
  const typed = after.length - head - tail;
  const like = oldStyles[head - 1] ?? oldStyles[before.length - tail] ?? {};
  const styles = [...oldStyles.slice(0, head), ...Array.from({ length: typed }, () => ({ ...like })), ...oldStyles.slice(before.length - tail)];
  return toMarks(styles);
}

function layer(raw: unknown, media: (url: unknown) => boolean): Layer | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (o.type === "countdown") {
    const minutes = num(o.minutes, 1, 600, 10);
    return {
      ...base(o),
      type: "countdown",
      ...textLook(o),
      mode: o.mode === "in" ? "in" : "at",
      time: typeof o.time === "string" && TIME.test(o.time) ? o.time : "09:00",
      minutes: Math.round(minutes),
      after: typeof o.after === "string" ? o.after.slice(0, 120) : "",
      // A week either way is plenty; anything else is ignored (and worked out from the settings).
      ...(typeof o.until === "number" && Number.isFinite(o.until) && Math.abs(o.until - Date.now()) < 7 * 86_400_000 && { until: Math.round(o.until) }),
    };
  }
  if (o.type === "text") {
    return {
      ...base(o),
      type: "text",
      text: typeof o.text === "string" ? o.text.slice(0, MAX_TEXT) : "",
      font: pick(o.font, CANVAS_FONTS, "inter"),
      size: num(o.size, 8, 600, 64),
      weight: pick(o.weight, WEIGHTS, 700),
      color: colour(o.color, "#ffffff"),
      align: pick(o.align, ["left", "center", "right"] as const, "center"),
      valign: pick(o.valign, ["top", "middle", "bottom"] as const, "middle"),
      lineHeight: num(o.lineHeight, 0.7, 3, 1.2),
      letterSpacing: num(o.letterSpacing, -0.1, 1, 0),
      italic: o.italic === true,
      uppercase: o.uppercase === true,
      shadow: o.shadow === true,
      ...(o.fit === true && { fit: true }),
      ...((): { marks?: TextMark[] } => {
        const marks = cleanMarks(o.marks, typeof o.text === "string" ? Math.min(o.text.length, MAX_TEXT) : 0);
        return marks ? { marks } : {};
      })(),
      ...((): { picture?: WordsPicture } => {
        // Only this app's own pictures, in a sensible place.
        const p = o.picture && typeof o.picture === "object" ? (o.picture as Record<string, unknown>) : null;
        if (!p || !media(p.src)) return {};
        return {
          picture: {
            src: p.src as string,
            dx: num(p.dx, -2, 2, 0),
            dy: num(p.dy, -2, 2, 0),
            dw: num(p.dw, 0.05, 5, 1),
            dh: num(p.dh, 0.05, 5, 1),
            ...(p.same === true && { same: true }),
            ...(typeof p.public_id === "string" && p.public_id.length < 300 && { public_id: p.public_id }),
            ...(media(p.dark) && { dark: p.dark as string }),
            ...(media(p.ids) && { ids: p.ids as string }),
            ...(typeof p.key === "number" && Number.isInteger(p.key) && p.key >= 0 && p.key < 100 && { key: p.key }),
          },
        };
      })(),
    };
  }
  if (o.type === "image") {
    // Only this app's own uploads reach a screen.
    if (!media(o.src)) return null;
    return {
      ...base(o),
      type: "image",
      src: o.src as string,
      ...(typeof o.public_id === "string" && o.public_id.length < 300 && { public_id: o.public_id }),
      fit: pick(o.fit, FITS, "cover"),
      radius: num(o.radius, 0, 1000, 0),
    };
  }
  if (o.type === "video") {
    if (typeof o.key !== "string" || !/^[0-9a-f]{64}$/.test(o.key)) return null;
    return {
      ...base(o),
      type: "video",
      key: o.key,
      name: typeof o.name === "string" ? o.name.slice(0, 255) : "",
      size: num(o.size, 0, 1e12, 0),
      ...(media(o.poster) && { poster: o.poster as string }),
      ...(typeof o.public_id === "string" && o.public_id.length < 300 && { public_id: o.public_id }),
      play: Math.round(num(o.play, 0, MAX_STEPS, 0)),
      at: num(o.at, 0, 600_000, 0),
      loops: o.loops === true,
      muted: o.muted === true,
    };
  }
  if (o.type === "html") {
    // Its drawing is cleaned where it's shown; here only its size is held in.
    if (typeof o.html !== "string" || !o.html || o.html.length > MAX_HTML) return null;
    return {
      ...base(o),
      type: "html",
      html: o.html,
      nw: num(o.nw, 1, 20_000, 100),
      nh: num(o.nh, 1, 20_000, 100),
      ...(o.words === true && { words: true }),
      ...((): { picture?: { src: string; public_id?: string } } => {
        const p = o.picture && typeof o.picture === "object" ? (o.picture as Record<string, unknown>) : null;
        if (!p || !media(p.src)) return {};
        return { picture: { src: p.src as string, ...(typeof p.public_id === "string" && p.public_id.length < 300 && { public_id: p.public_id }) } };
      })(),
      ...((): { files?: string[] } => {
        const files = (Array.isArray(o.files) ? o.files : []).filter((f): f is string => typeof f === "string" && f.length > 0 && f.length < 300).slice(0, 40);
        return files.length ? { files } : {};
      })(),
    };
  }
  if (o.type === "chart") {
    const points = (Array.isArray(o.points) ? o.points : [])
      .slice(0, MAX_POINTS)
      .map((p) => (p && typeof p === "object" ? (p as Record<string, unknown>) : {}))
      .map((p) => ({ label: typeof p.label === "string" ? p.label.slice(0, 60) : "", value: num(p.value, -1e12, 1e12, 0) }));
    const palette = (Array.isArray(o.palette) ? o.palette : []).slice(0, MAX_POINTS).map((c) => colour(c, "")).filter(Boolean);
    return {
      ...base(o),
      type: "chart",
      kind: pick(o.kind, CHART_KINDS, "column"),
      points,
      title: typeof o.title === "string" ? o.title.slice(0, 120) : "",
      font: pick(o.font, CANVAS_FONTS, "inter"),
      color: colour(o.color, "#ffffff"),
      palette: palette.length ? palette : [...CHART_PALETTE],
      showValues: o.showValues !== false,
      prefix: typeof o.prefix === "string" ? o.prefix.slice(0, 8) : "",
      suffix: typeof o.suffix === "string" ? o.suffix.slice(0, 16) : "",
    };
  }
  if (o.type === "qr") {
    const url = qrUrl(o.url);
    if (!url) return null;
    const plain = (v: unknown, fallback: string) => (v === "transparent" ? fallback : colour(v, fallback));
    const g = o.logo && typeof o.logo === "object" ? (o.logo as Record<string, unknown>) : null;
    return {
      ...base(o),
      type: "qr",
      url,
      style: pick(o.style, QR_STYLES, "rounded"),
      color: plain(o.color, "#000000"),
      background: plain(o.background, "#ffffff"),
      radius: num(o.radius, 0, 1000, 0),
      ...(g && media(g.src) && { logo: { src: g.src as string, ...(typeof g.public_id === "string" && g.public_id.length < 300 && { public_id: g.public_id }) } }),
    };
  }
  if (o.type === "shape") {
    return {
      ...base(o),
      type: "shape",
      shape: pick(o.shape, ["rect", "ellipse"] as const, "rect"),
      fill: colour(o.fill, "#1ed760"),
      stroke: colour(o.stroke, "transparent"),
      strokeWidth: num(o.strokeWidth, 0, 200, 0),
      radius: num(o.radius, 0, 1000, 0),
    };
  }
  return null;
}

/**
 * A canvas from anywhere (the database, a screen's payload), with only what
 * it may hold. `media` says which picture addresses may be drawn: the screens
 * pass lib/display/theme.ts isOwnMedia; a picture that fails is dropped.
 */
/** A transition from anywhere (a page, a picture slide, a screen's payload): only what it may be, or null. */
export function cleanTransition(raw: unknown): Transition | null {
  const t = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  return t ? { effect: pick(t.effect, TRANSITIONS, DEFAULT_TRANSITION.effect), speed: pick(t.speed, Object.keys(SPEEDS) as TransitionSpeed[], DEFAULT_TRANSITION.speed) } : null;
}

/** A gradient from anywhere: two to six plain colours, or none. */
function cleanGradient(raw: unknown): PageGradient | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const g = raw as Record<string, unknown>;
  const stops = (Array.isArray(g.stops) ? g.stops : []).slice(0, 6).flatMap((s): PageGradient["stops"] => {
    const x = s && typeof s === "object" ? (s as Record<string, unknown>) : {};
    return typeof x.color === "string" && HEX.test(x.color) ? [{ color: x.color.toLowerCase(), at: num(x.at, 0, 100, 0) }] : [];
  });
  if (stops.length < 2) return undefined;
  if (g.from && typeof g.from === "object") {
    const f = g.from as Record<string, unknown>;
    return { from: { x: num(f.x, -100, 200, 50), y: num(f.y, -100, 200, 50), w: num(f.w, 5, 300, 100), h: num(f.h, 5, 300, 100) }, stops };
  }
  return { angle: num(g.angle, 0, 360, 180), stops };
}

/** A page's background as CSS: its gradient, else its colour. */
export function pageFill(bg: Pick<PageBackground, "color" | "gradient">): string {
  const g = bg.gradient;
  if (!g) return bg.color;
  const stops = g.stops.map((s) => `${s.color} ${s.at}%`).join(", ");
  return g.from ? `radial-gradient(${g.from.w}% ${g.from.h}% at ${g.from.x}% ${g.from.y}%, ${stops})` : `linear-gradient(${g.angle ?? 180}deg, ${stops})`;
}

export function parseCanvas(raw: unknown, media: (url: unknown) => boolean): CanvasDoc {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const bg = o.background && typeof o.background === "object" ? (o.background as Record<string, unknown>) : {};
  const image = media(bg.image) ? (bg.image as string) : undefined;
  const layers = (Array.isArray(o.layers) ? o.layers : [])
    .slice(0, MAX_LAYERS)
    .map((l) => layer(l, media))
    .filter((l): l is Layer => !!l);
  const transition = cleanTransition(o.transition);
  const gradient = cleanGradient(bg.gradient);
  // Ids are how the editor finds a layer: no two alike.
  const seen = new Set<string>();
  for (const l of layers) {
    while (seen.has(l.id)) l.id = newId();
    seen.add(l.id);
  }
  return {
    v: 1,
    background: {
      color: colour(bg.color, "#000000"),
      ...(gradient && { gradient }),
      ...(image && { image }),
      ...(image && typeof bg.public_id === "string" && bg.public_id.length < 300 && { public_id: bg.public_id }),
      ...(image && FITS.includes(bg.fit as Fit) && bg.fit !== "cover" && { fit: bg.fit as Fit }),
      ...(image && typeof bg.scale === "number" && bg.scale !== 1 && { scale: num(bg.scale, 0.1, 4, 1) }),
      ...(image && typeof bg.blur === "number" && bg.blur > 0 && { blur: num(bg.blur, 0, 60, 0) }),
      ...(typeof bg.overlay === "string" && HEX.test(bg.overlay) && bg.overlay.toLowerCase() !== "#000000" && { overlay: bg.overlay.toLowerCase() }),
      dim: num(bg.dim, 0, 1, 0),
    },
    layers,
    ...(transition ? { transition } : {}),
    ...(typeof o.notes === "string" && o.notes.trim() ? { notes: o.notes.slice(0, MAX_NOTES) } : {}),
    ...((): { fonts?: DeckFont[] } => {
      // Only fonts from this app's own storage, under names its layers can't mistake for anything else.
      const fonts = (Array.isArray(o.fonts) ? o.fonts : []).slice(0, MAX_FONTS).flatMap((f): DeckFont[] => {
        const x = f && typeof f === "object" ? (f as Record<string, unknown>) : {};
        if (typeof x.family !== "string" || !DECK_FAMILY.test(x.family) || !isOwnFont(x.src)) return [];
        return [{ family: x.family, src: x.src as string, weight: Math.round(num(x.weight, 100, 900, 400)), style: x.style === "italic" ? "italic" : "normal" }];
      });
      return fonts.length ? { fonts } : {};
    })(),
  };
}

/** An imported element's words, as plain text (its name in lists). */
export const htmlWords = (html: string) =>
  html
    .replace(/<(br|\/div|\/p)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();

/** The most an imported element's drawing holds, and the most fonts a page brings. */
export const MAX_HTML = 200_000;
const MAX_FONTS = 24;
/** The names deck fonts go by (lib/slides/pptx-import.ts). */
export const DECK_FAMILY = /^rdkf-[a-z0-9]{6,40}$/;
/** Where deck fonts are kept: this app's public deck-fonts bucket (migration 0100). */
export function isOwnFont(url: unknown): url is string {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  return typeof url === "string" && !!base && new RegExp(`^${base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/storage/v1/object/public/deck-fonts/[0-9a-f-]{36}/[0-9a-f]{16,64}\\.(ttf|otf|woff2?)$`).test(url);
}

/** The page as screens get it: the speaker notes stay in the console. */
export function forScreens(doc: CanvasDoc): CanvasDoc {
  if (doc.notes === undefined) return doc;
  const rest = { ...doc };
  delete rest.notes;
  return rest;
}

// ── Making ───────────────────────────────────────────────────────────────

/** A new page's colour: black, like the canvas round it, with white words (any colour can be chosen). */
export const PAGE_COLOUR = "#000000";
/** Words on a dark page, and on a light one. */
export const INK = "#ffffff";
export const INK_ON_LIGHT = "#111111";

/** Whether a colour is light (dark words and buttons go on it). */
export function isLight(hex: string): boolean {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return false;
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 150;
}

/** Whether words added to a page should be dark: its colour is light, or most of its gradient is. Over a picture, white. */
export function lightPage(bg: Pick<PageBackground, "color" | "gradient" | "image">): boolean {
  if (bg.image) return false;
  const stops = bg.gradient?.stops;
  return stops?.length ? stops.filter((s) => isLight(s.color)).length > stops.length / 2 : isLight(bg.color);
}

/** The colour words, a countdown or a chart start in on a page: one that reads on it. */
export const inkOn = (doc: Pick<CanvasDoc, "background">) => (lightPage(doc.background) ? INK_ON_LIGHT : INK);

/** A new page: black and empty (the editor offers what to add). */
export function emptyCanvas(): CanvasDoc {
  return { v: 1, background: { color: PAGE_COLOUR, dim: 0 }, layers: [] };
}

/** Whether a page has anything on it: a layer, a picture, a colour of its own, or notes. */
export const hasContent = (doc: CanvasDoc) => doc.layers.length > 0 || !!doc.background.image || !!doc.background.gradient || doc.background.color !== PAGE_COLOUR || !!doc.notes?.trim();

/**
 * The words a page starts with, in the look of a text slide: a small line in
 * spaced capitals ("TITLE") over large bold words, in the middle. Two
 * layers, each moved and changed on its own.
 */
export function titleAndText(ink: string = INK): [TextLayer, TextLayer] {
  return [
    newText({ text: "Title", font: "sans", size: 30, weight: 700, color: ink === INK_ON_LIGHT ? "#6b7280" : "#a1a1aa", uppercase: true, letterSpacing: 0.3, x: 260, y: 448, w: 1400, h: 56 }),
    newText({ text: "This is a text", font: "inter", size: 120, weight: 800, color: ink, x: 160, y: 504, w: 1600, h: 160 }),
  ];
}

export function newText(over: Partial<TextLayer> = {}): TextLayer {
  return {
    id: newId(),
    type: "text",
    x: 260,
    y: 440,
    w: 1400,
    h: 200,
    rotation: 0,
    opacity: 1,
    text: "Add your text",
    font: "inter",
    size: 80,
    weight: 700,
    color: INK,
    align: "center",
    valign: "middle",
    lineHeight: 1.2,
    letterSpacing: 0,
    italic: false,
    uppercase: false,
    shadow: false,
    ...over,
  };
}

/** A picture, its natural shape kept, fitted to half the page and centred. */
export function newImage(src: string, naturalW: number, naturalH: number, public_id?: string): ImageLayer {
  const ratio = naturalW > 0 && naturalH > 0 ? naturalW / naturalH : 16 / 9;
  let w = CANVAS_W / 2;
  let h = w / ratio;
  if (h > CANVAS_H * 0.7) {
    h = CANVAS_H * 0.7;
    w = h * ratio;
  }
  return { id: newId(), type: "image", x: Math.round((CANVAS_W - w) / 2), y: Math.round((CANVAS_H - h) / 2), w: Math.round(w), h: Math.round(h), rotation: 0, opacity: 1, src, ...(public_id && { public_id }), fit: "cover", radius: 0 };
}

/** A countdown to 9:00 (or the minutes chosen), big in the middle. */
export function newCountdown(over: Partial<CountdownLayer> = {}): CountdownLayer {
  const look: Omit<TextLayer, "type" | "text"> & { type?: string; text?: string } = newText({ size: 300, weight: 800, x: 160, y: 380, w: 1600, h: 380, lineHeight: 1.1 });
  delete look.type;
  delete look.text;
  return { ...(look as Omit<TextLayer, "type" | "text">), id: newId(), type: "countdown", mode: "at", time: "09:00", minutes: 10, after: "Welcome!", ...over };
}

/** A countdown as a countdown slide looks: its words above, in the church's green, the time large under them. */
export function countdownWithWords(ink: string = INK): [TextLayer, CountdownLayer] {
  return [newText({ text: "Service starts in", size: 84, weight: 800, color: "#1ed760", x: 260, y: 250, w: 1400, h: 120 }), newCountdown({ color: ink })];
}

/** The page as it goes to the screen: each countdown given the exact moment it counts to, from now. */
export function resolveCountdowns(doc: CanvasDoc, now: number, until: (l: CountdownLayer, now: number) => number): CanvasDoc {
  if (!doc.layers.some((l) => l.type === "countdown")) return doc;
  return { ...doc, layers: doc.layers.map((l) => (l.type === "countdown" ? { ...l, until: until(l, now) } : l)) };
}

/** A chart to start from. The editor has no button for one now (the owner, 2027-01-02); charts already on slides still show and can be changed. */
export function newChart(over: Partial<ChartLayer> = {}): ChartLayer {
  const w = 1400;
  const h = 760;
  return {
    id: newId(),
    type: "chart",
    x: (CANVAS_W - w) / 2,
    y: (CANVAS_H - h) / 2,
    w,
    h,
    rotation: 0,
    opacity: 1,
    kind: "column",
    points: [
      { label: "Jan", value: 120 },
      { label: "Feb", value: 150 },
      { label: "Mar", value: 135 },
      { label: "Apr", value: 180 },
    ],
    title: "Attendance",
    font: "inter",
    color: "#ffffff",
    palette: [...CHART_PALETTE],
    showValues: true,
    prefix: "",
    suffix: "",
    ...over,
  };
}

/** A QR code for a link: black on white, big enough to scan from a seat. */
export function newQr(url: string): QrLayer {
  const size = 480;
  return { id: newId(), type: "qr", x: (CANVAS_W - size) / 2, y: (CANVAS_H - size) / 2, w: size, h: size, rotation: 0, opacity: 1, url, style: "rounded", color: "#000000", background: "#ffffff", radius: 32 };
}

export function newShape(shape: ShapeLayer["shape"]): ShapeLayer {
  const size = 360;
  return { id: newId(), type: "shape", shape, x: (CANVAS_W - size) / 2, y: (CANVAS_H - size) / 2, w: size, h: size, rotation: 0, opacity: 1, fill: "#1ed760", stroke: "transparent", strokeWidth: 0, radius: shape === "rect" ? 24 : 0 };
}

// ── Changing (each returns a new page; the old one is the undo step) ──────

export function updateLayer(doc: CanvasDoc, id: string, change: Partial<Layer>): CanvasDoc {
  return { ...doc, layers: doc.layers.map((l) => (l.id === id ? ({ ...l, ...change, id: l.id, type: l.type } as Layer) : l)) };
}

export function addLayer(doc: CanvasDoc, l: Layer): CanvasDoc {
  if (doc.layers.length >= MAX_LAYERS) return doc;
  return { ...doc, layers: [...doc.layers, l] };
}

export function removeLayer(doc: CanvasDoc, id: string): CanvasDoc {
  return { ...doc, layers: doc.layers.filter((l) => l.id !== id) };
}

/** A copy just above the original, nudged down and right so it shows. */
export function duplicateLayer(doc: CanvasDoc, id: string): { doc: CanvasDoc; id: string | null } {
  const at = doc.layers.findIndex((l) => l.id === id);
  if (at < 0 || doc.layers.length >= MAX_LAYERS) return { doc, id: null };
  const copy = { ...doc.layers[at], id: newId(), x: doc.layers[at].x + 40, y: doc.layers[at].y + 40 } as Layer;
  delete copy.locked;
  const layers = [...doc.layers];
  layers.splice(at + 1, 0, copy);
  return { doc: { ...doc, layers }, id: copy.id };
}

// ── Several layers at once ───────────────────────────────────────────────

/** A layer and the rest of its group (just it, when it has none). */
export function groupOf(doc: CanvasDoc, id: string): string[] {
  const l = doc.layers.find((x) => x.id === id);
  if (!l) return [];
  return l.group ? doc.layers.filter((x) => x.group === l.group).map((x) => x.id) : [id];
}

/** The box around some layers (their boxes, as drawn before any rotation). */
export function boundsOf(layers: Pick<Layer, "x" | "y" | "w" | "h">[]): { x: number; y: number; w: number; h: number } {
  const x = Math.min(...layers.map((l) => l.x));
  const y = Math.min(...layers.map((l) => l.y));
  return { x, y, w: Math.max(...layers.map((l) => l.x + l.w)) - x, h: Math.max(...layers.map((l) => l.y + l.h)) - y };
}

/** Each of the layers moved by the same amount. */
export function moveLayers(doc: CanvasDoc, ids: string[], dx: number, dy: number): CanvasDoc {
  const set = new Set(ids);
  return { ...doc, layers: doc.layers.map((l) => (set.has(l.id) ? { ...l, x: Math.round(l.x + dx), y: Math.round(l.y + dy) } : l)) };
}

export function removeLayers(doc: CanvasDoc, ids: string[]): CanvasDoc {
  const set = new Set(ids);
  return { ...doc, layers: doc.layers.filter((l) => !set.has(l.id)) };
}

/** Copies of the layers, each just above its original, nudged down and right; copies of a group form a group of their own. */
export function duplicateLayers(doc: CanvasDoc, ids: string[]): { doc: CanvasDoc; ids: string[] } {
  const set = new Set(ids);
  if (doc.layers.length + set.size > MAX_LAYERS) return { doc, ids: [] };
  const groups = new Map<string, string>();
  const made: string[] = [];
  const layers: Layer[] = [];
  for (const l of doc.layers) {
    layers.push(l);
    if (!set.has(l.id)) continue;
    const copy = { ...l, id: newId(), x: l.x + 40, y: l.y + 40 } as Layer;
    delete copy.locked;
    if (l.group) {
      if (!groups.has(l.group)) groups.set(l.group, newId());
      copy.group = groups.get(l.group);
    }
    layers.push(copy);
    made.push(copy.id);
  }
  return { doc: { ...doc, layers }, ids: made };
}

export type Align = "left" | "center" | "right" | "top" | "middle" | "bottom";

/** Lined up on the box around them; one layer alone (or one group) lines up on the page. */
export function alignLayers(doc: CanvasDoc, ids: string[], how: Align): CanvasDoc {
  const set = new Set(ids);
  const picked = doc.layers.filter((l) => set.has(l.id));
  if (!picked.length) return doc;
  // One thing (a layer, or a whole group): to the page. Several: to each other.
  const oneThing = picked.length === 1 || (!!picked[0].group && picked.every((l) => l.group === picked[0].group));
  const box = oneThing && picked.length === 1 ? { x: 0, y: 0, w: CANVAS_W, h: CANVAS_H } : boundsOf(picked);
  if (oneThing && picked.length > 1) {
    // A group moves as one, to the page.
    const g = boundsOf(picked);
    const dx = how === "left" ? -g.x : how === "center" ? (CANVAS_W - g.w) / 2 - g.x : how === "right" ? CANVAS_W - g.w - g.x : 0;
    const dy = how === "top" ? -g.y : how === "middle" ? (CANVAS_H - g.h) / 2 - g.y : how === "bottom" ? CANVAS_H - g.h - g.y : 0;
    return moveLayers(doc, ids, dx, dy);
  }
  return {
    ...doc,
    layers: doc.layers.map((l) => {
      if (!set.has(l.id)) return l;
      const x = how === "left" ? box.x : how === "center" ? box.x + (box.w - l.w) / 2 : how === "right" ? box.x + box.w - l.w : l.x;
      const y = how === "top" ? box.y : how === "middle" ? box.y + (box.h - l.h) / 2 : how === "bottom" ? box.y + box.h - l.h : l.y;
      return { ...l, x: Math.round(x), y: Math.round(y) };
    }),
  };
}

/** Even gaps between them, across (or down): the first and last stay where they are. */
export function distributeLayers(doc: CanvasDoc, ids: string[], axis: "x" | "y"): CanvasDoc {
  const set = new Set(ids);
  const picked = doc.layers.filter((l) => set.has(l.id));
  if (picked.length < 3) return doc;
  const size = axis === "x" ? "w" : "h";
  const sorted = [...picked].sort((a, b) => a[axis] - b[axis]);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const span = last[axis] + last[size] - first[axis];
  const gap = (span - sorted.reduce((n, l) => n + l[size], 0)) / (sorted.length - 1);
  const to = new Map<string, number>();
  let at = first[axis];
  for (const l of sorted) {
    to.set(l.id, Math.round(at));
    at += l[size] + gap;
  }
  return { ...doc, layers: doc.layers.map((l) => (to.has(l.id) ? { ...l, [axis]: to.get(l.id)! } : l)) };
}

/** The layers as one group (or no group at all). */
export function groupLayers(doc: CanvasDoc, ids: string[], on: boolean): CanvasDoc {
  const set = new Set(ids);
  const group = newId();
  return {
    ...doc,
    layers: doc.layers.map((l) => {
      if (!set.has(l.id)) return l;
      if (on) return { ...l, group };
      const rest = { ...l };
      delete rest.group;
      return rest;
    }),
  };
}

export type Arrange = "front" | "forward" | "backward" | "back";

/** Moves a layer in the stack: over or under the others, or one step. */
export function arrange(doc: CanvasDoc, id: string, how: Arrange): CanvasDoc {
  const at = doc.layers.findIndex((l) => l.id === id);
  if (at < 0) return doc;
  const layers = [...doc.layers];
  const [l] = layers.splice(at, 1);
  const to = how === "front" ? layers.length : how === "back" ? 0 : how === "forward" ? Math.min(layers.length, at + 1) : Math.max(0, at - 1);
  layers.splice(to, 0, l);
  return { ...doc, layers };
}

/** The words on a page, top layer first: a slide's name in the list when it has no title. */
export function canvasWords(doc: CanvasDoc): string {
  return [...doc.layers]
    .reverse()
    .filter((l): l is TextLayer | HtmlLayer => (l.type === "text" || (l.type === "html" && !!l.words)) && !l.hidden)
    .map((l) => (l.type === "text" ? l.text : htmlWords(l.html).replace(/\n/g, " ")).trim())
    .filter(Boolean)
    .join(" · ");
}

/** The pictures on a page, for the projector to fetch ahead. */
export const canvasPictures = (doc: CanvasDoc): string[] => [
  ...(doc.background.image ? [doc.background.image] : []),
  ...doc.layers.filter((l): l is ImageLayer => l.type === "image" && !l.hidden).map((l) => l.src),
  ...doc.layers.flatMap((l) => (l.type === "video" && !l.hidden && l.poster ? [l.poster] : [])),
  ...doc.layers.flatMap((l) => (l.type === "qr" && !l.hidden && l.logo ? [l.logo.src] : [])),
  // An imported element's pictures (its img and background addresses).
  ...doc.layers.flatMap((l) => (l.type === "html" && !l.hidden && l.picture ? [l.picture.src] : [])),
  ...doc.layers.flatMap((l) => (l.type === "html" && !l.hidden && !l.picture ? [...l.html.matchAll(/(?:src="|url\(&quot;|url\(")(https:\/\/res\.cloudinary\.com\/[^"&)]+)/g)].map((m) => m[1]) : [])),
];

/**
 * The Cloudinary ids of a page's uploaded pictures (its background and its
 * picture layers), read straight from what's stored: for deleting a file
 * once no slide shows it any more.
 */
export function canvasFileIds(raw: unknown): string[] {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const ids: unknown[] = [];
  const bg = o.background && typeof o.background === "object" ? (o.background as Record<string, unknown>) : {};
  if (bg.image) ids.push(bg.public_id);
  for (const l of Array.isArray(o.layers) ? o.layers : []) {
    if (!l || typeof l !== "object") continue;
    const layer = l as Record<string, unknown>;
    if (layer.type === "image" || layer.type === "video") ids.push(layer.public_id);
    if (layer.type === "html" && Array.isArray(layer.files)) ids.push(...layer.files);
    if (layer.type === "qr" && layer.logo && typeof layer.logo === "object") ids.push((layer.logo as Record<string, unknown>).public_id);
    // An imported text's words picture.
    if (layer.picture && typeof layer.picture === "object") ids.push((layer.picture as Record<string, unknown>).public_id);
  }
  return [...new Set(ids.filter((v): v is string => typeof v === "string" && v.length > 0 && v.length < 300))];
}

// ── Snapping ─────────────────────────────────────────────────────────────

/** How near (page units) an edge or centre must come to a guide to snap to it. */
export const SNAP = 12;

/**
 * Where a moving box settles: its left, centre or right onto the page's
 * edges and centre line, or another layer's, when within SNAP. Returns the
 * corrected position and the guides it snapped to, for the editor to draw.
 */
export function snapMove(box: { x: number; y: number; w: number; h: number }, others: { x: number; y: number; w: number; h: number }[]): { x: number; y: number; guides: { v: number[]; h: number[] } } {
  const xs = [0, CANVAS_W / 2, CANVAS_W, ...others.flatMap((o) => [o.x, o.x + o.w / 2, o.x + o.w])];
  const ys = [0, CANVAS_H / 2, CANVAS_H, ...others.flatMap((o) => [o.y, o.y + o.h / 2, o.y + o.h])];
  const best = (edges: number[], targets: number[]) => {
    let pick: { shift: number; at: number } | null = null;
    for (const e of edges)
      for (const t of targets) {
        const d = t - e;
        if (Math.abs(d) <= SNAP && (!pick || Math.abs(d) < Math.abs(pick.shift))) pick = { shift: d, at: t };
      }
    return pick;
  };
  const sx = best([box.x, box.x + box.w / 2, box.x + box.w], xs);
  const sy = best([box.y, box.y + box.h / 2, box.y + box.h], ys);
  return { x: box.x + (sx?.shift ?? 0), y: box.y + (sy?.shift ?? 0), guides: { v: sx ? [sx.at] : [], h: sy ? [sy.at] : [] } };
}
