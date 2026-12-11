// Public slide templates every church can start from (Slides → Templates):
// sorted into categories (Prayer point first; Offering and others to come),
// each a set of designed slides, every part its own layer to change: the
// title, each prayer, the numbers, the lines. Using one makes a new
// presentation of the church's own with copies of its slides.

import { newId, newText, type CanvasDoc, type ImageLayer, type Layer, type ShapeLayer, type TextLayer } from "./canvas";

export interface TemplateCategory {
  id: string;
  name: string;
}

export interface SlideTemplate {
  id: string;
  category: string;
  name: string;
  /** A line about its look, under its name. */
  look: string;
  /** Its slides, fresh each time (new layer ids for every copy). */
  slides: () => { title: string; doc: CanvasDoc }[];
}

export const TEMPLATE_CATEGORIES: TemplateCategory[] = [{ id: "prayer-point", name: "Prayer point" }];

// ── Prayer point: "Night" ─────────────────────────────────────────────────
// After a revival poster: near-black with film grain, a warm glow and a blue
// one, a tall condensed title, the prayers large and plain.

const NIGHT_BG = "/templates/prayer-point/night.jpg";
const ACCENT = "#ff7a1a";
const WHITE = "#f7f5f2";

const line = (x: number, y: number, w: number, opacity = 0.35, group?: string): ShapeLayer => ({
  id: newId(),
  type: "shape",
  shape: "rect",
  x,
  y,
  w,
  h: 2,
  rotation: 0,
  opacity,
  fill: "#ffffff",
  stroke: "transparent",
  strokeWidth: 0,
  radius: 0,
  ...(group && { group }),
});

/** The slide's heading: a short accent bar and PRAYER POINT beside it, top left. */
function heading(): Layer[] {
  const group = newId();
  return [
    {
      id: newId(),
      type: "shape",
      shape: "rect",
      x: 140,
      y: 122,
      w: 12,
      h: 70,
      rotation: 0,
      opacity: 1,
      fill: ACCENT,
      stroke: "transparent",
      strokeWidth: 0,
      radius: 2,
      group,
    },
    newText({
      text: "Prayer point",
      font: "tall",
      size: 78,
      weight: 400,
      color: WHITE,
      align: "left",
      valign: "middle",
      uppercase: true,
      letterSpacing: 0.06,
      lineHeight: 1,
      x: 172,
      y: 112,
      w: 900,
      h: 90,
      group,
    }),
  ];
}

/** A large word behind the prayers, barely there. */
const watermark = (): TextLayer =>
  newText({
    text: "Pray",
    font: "tall",
    size: 620,
    weight: 400,
    color: "#ffffff",
    align: "right",
    valign: "bottom",
    uppercase: true,
    letterSpacing: 0.02,
    lineHeight: 0.85,
    opacity: 0.05,
    x: 760,
    y: 420,
    w: 1140,
    h: 640,
  });

const page = (layers: Layer[]): CanvasDoc => ({
  v: 1,
  background: { color: "#0b0b0d", image: NIGHT_BG, fit: "cover", dim: 0 },
  layers,
  transition: { effect: "fade", speed: "medium" },
});

const SAMPLE = [
  "Father, let Your grace speak for me and empower me in this season, in Jesus' name.",
  "Lord, order my steps and let every decision I make be led by Your Spirit.",
  "Every door of blessing shut against my family, be opened now, in Jesus' name.",
  "Father, fill this house with Your presence and let Your word grow in our hearts.",
  "Lord, have mercy on me this year and glorify Your name in my life.",
];

const night: SlideTemplate = {
  id: "prayer-point-night",
  category: "prayer-point",
  name: "Night",
  look: "Black grain, warm and blue glow, tall heading",
  slides: () => [
    // 1. One prayer, large.
    {
      title: "Prayer point",
      doc: page([
        watermark(),
        ...heading(),
        newText({
          text: SAMPLE[0],
          font: "bold",
          size: 92,
          weight: 800,
          color: WHITE,
          align: "left",
          valign: "middle",
          lineHeight: 1.12,
          x: 140,
          y: 290,
          w: 1480,
          h: 600,
        }),
        line(140, 960, 220, 0.5),
      ]),
    },
    // 2. Five prayers, numbered: each number and prayer together, a line between.
    {
      title: "Prayer points",
      doc: page([
        watermark(),
        ...heading(),
        ...SAMPLE.flatMap((text, i): Layer[] => {
          const group = newId();
          const y = 262 + i * 152;
          return [
            newText({
              text: String(i + 1).padStart(2, "0"),
              font: "tall",
              size: 88,
              weight: 400,
              color: ACCENT,
              align: "left",
              valign: "middle",
              lineHeight: 1,
              x: 140,
              y,
              w: 130,
              h: 130,
              group,
            }),
            newText({
              text,
              font: "bold",
              size: 44,
              weight: 700,
              color: WHITE,
              align: "left",
              valign: "middle",
              lineHeight: 1.18,
              x: 290,
              y,
              w: 1490,
              h: 130,
              group,
            }),
            ...(i < SAMPLE.length - 1 ? [line(290, y + 140, 1490, 0.14)] : []),
          ];
        }),
      ]),
    },
    // 3. The background alone, between prayers.
    { title: "Background", doc: page([]) },
  ],
};

// ── Prayer point: "Glow" ──────────────────────────────────────────────────
// After a modern hero section: black, a red-orange glow rising from the
// bottom with blue beside it, clean sans words, orange for small labels,
// and a wooden cross catching the light.

const GLOW_BG = "/templates/prayer-point/glow.jpg";
const CROSS = "/templates/prayer-point/cross.png";
const FLAME = "#ff5a1f";

const glowPage = (layers: Layer[]): CanvasDoc => ({
  v: 1,
  background: { color: "#09090b", image: GLOW_BG, fit: "cover", dim: 0 },
  layers,
  transition: { effect: "fade", speed: "medium" },
});

/** The cross picture (462×1051), standing at x, y, h tall. */
const cross = (x: number, y: number, h: number, opacity = 1): ImageLayer => ({
  id: newId(),
  type: "image",
  x,
  y,
  w: Math.round((h * 462) / 1051),
  h,
  rotation: 0,
  opacity,
  src: CROSS,
  fit: "contain",
  radius: 0,
});

/** A small label: an orange dot and PRAYER POINT, letter-spaced. */
function label(x: number, y: number): Layer[] {
  const group = newId();
  return [
    { id: newId(), type: "shape", shape: "ellipse", x, y: y + 17, w: 16, h: 16, rotation: 0, opacity: 1, fill: FLAME, stroke: "transparent", strokeWidth: 0, radius: 0, group },
    newText({
      text: "Prayer point",
      font: "inter",
      size: 30,
      weight: 600,
      color: FLAME,
      align: "left",
      valign: "middle",
      uppercase: true,
      letterSpacing: 0.18,
      lineHeight: 1,
      x: x + 34,
      y,
      w: 600,
      h: 50,
      group,
    }),
  ];
}

/** The cross behind everything, bottom right and cut by the edge, barely there: like Night's PRAY. */
const crossMark = () => cross(1430, 330, 1000, 0.22);

const glow: SlideTemplate = {
  id: "prayer-point-glow",
  category: "prayer-point",
  name: "Glow",
  look: "Black, a red and blue glow, the cross",
  slides: () => [
    // 1. One prayer, large.
    {
      title: "Prayer point",
      doc: glowPage([
        crossMark(),
        ...label(140, 170),
        newText({ text: SAMPLE[0], font: "inter", size: 80, weight: 600, color: "#ffffff", align: "left", valign: "middle", lineHeight: 1.1, letterSpacing: -0.02, x: 140, y: 250, w: 1140, h: 560 }),
      ]),
    },
    // 2. Five prayers in a column, the heading to the left.
    {
      title: "Prayer points",
      doc: glowPage([
        crossMark(),
        ...label(120, 120),
        newText({ text: "Pray with us", font: "inter", size: 72, weight: 600, color: "#ffffff", align: "left", valign: "top", lineHeight: 1.05, letterSpacing: -0.02, x: 120, y: 190, w: 560, h: 200 }),
        ...SAMPLE.flatMap((text, i): Layer[] => {
          const group = newId();
          const y = 130 + i * 168;
          return [
            newText({ text: String(i + 1).padStart(2, "0"), font: "inter", size: 30, weight: 600, color: FLAME, align: "left", valign: "top", lineHeight: 1, x: 760, y: y + 12, w: 80, h: 40, group }),
            newText({ text, font: "inter", size: 40, weight: 500, color: "#ffffff", align: "left", valign: "top", lineHeight: 1.25, x: 850, y, w: 950, h: 130, group }),
            ...(i < SAMPLE.length - 1 ? [line(760, y + 146, 1040, 0.16)] : []),
          ];
        }),
      ]),
    },
    // 3. The background alone, between prayers.
    { title: "Background", doc: glowPage([crossMark()]) },
  ],
};

export const SLIDE_TEMPLATES: SlideTemplate[] = [night, glow];
