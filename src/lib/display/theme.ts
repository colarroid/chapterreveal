// How the projector looks: a background behind the words, and how the words
// are set. Each church has one look for scripture, one for songs and one for
// its text slides, kept in churches.settings.display. A theme travels with every slide to the output
// page, so the projector and vMix need nothing else to draw it.

import { OFFICE_SLIDES } from "@/lib/media-urls";

export type Background =
  | { type: "color"; color: string }
  /** `animate`: the colours drift slowly behind the words. */
  | { type: "gradient"; from: string; to: string; angle: number; animate?: boolean }
  | { type: "image"; url: string }
  | { type: "video"; url: string };

export type FontKey = "inter" | "serif" | "sans" | "bold" | "elegant" | "tall" | "classic" | "script" | "display" | "season";

/** How a new lyric slide comes onto the screen (songs; on by default). */
export type LyricTransition = "drop" | "rise" | "fade" | "zoom" | "none";

export const TRANSITIONS: { key: LyricTransition; label: string; hint: string }[] = [
  { key: "drop", label: "Drop in", hint: "Word by word from above, then a gentle float" },
  { key: "rise", label: "Rise", hint: "Word by word from below, then a gentle float" },
  { key: "fade", label: "Fade", hint: "The whole slide fades in" },
  { key: "zoom", label: "Zoom", hint: "The slide grows softly into place" },
  { key: "none", label: "None", hint: "The words change at once" },
];

/**
 * The lower third (the livestream outputs), set apart from the projector
 * look: where the words sit, how big, and whether in capitals.
 */
export interface LowerThird {
  position: "bottom" | "top";
  align: "left" | "center" | "right";
  /** Words in the frame outputs (see-through or green behind them). The green lower thirds stay white. */
  color: string;
  /** The largest the text may be, as a multiple of the standard size (0.7 to 1.6). */
  scale: number;
  uppercase: boolean;
  /** The text box: width as % of the space between the side margins (30 to 100). */
  width: number;
  /** ...and height as % of the screen's height (15 to 60). The words wrap and size to fit it. */
  height: number;
  /**
   * A shadow under the words, to lift them off busy video. On green (keyed
   * in vMix or OBS) it's solid and sharp-edged: a soft one keys out as a
   * green haze. On by default.
   */
  shadow: boolean;
  /**
   * A picture behind the words only (the rest of the screen stays green), a
   * wide one the church uploaded for it, with room above and below the
   * words. None when unset.
   */
  band?: LowerBand;
}

/** What can sit behind a lower third's words: a picture. */
export type LowerBand = Extract<Background, { type: "image" }>;

/** The key colour behind the livestream outputs: pure green (#00FF00), what the church keys on. */
export const CHROMA_GREEN = "#00ff00";

/** Every church's livestream lower third to start with (2026-11-30): a slim band at the bottom, centred, the words at 70% and shadowed. */
export const DEFAULT_LOWER: LowerThird = { position: "bottom", align: "center", color: "#ffffff", scale: 0.7, uppercase: false, width: 90, height: 15, shadow: true };
/** Lyrics' lower third: as scripture's, a little wider and in capitals. */
export const DEFAULT_LOWER_SONGS: LowerThird = { ...DEFAULT_LOWER, width: 95, uppercase: true };

/** Where the reference ("John 3:16 NKJV") goes: with the verse, or in a corner of the screen (the projector only; elsewhere under the verse). */
export type ReferencePlace = "below" | "above" | "top-left" | "top-right" | "bottom-left" | "bottom-right";
export const REFERENCE_PLACES: { key: ReferencePlace; label: string }[] = [
  { key: "below", label: "Under the verse" },
  { key: "above", label: "Above the verse" },
  { key: "top-left", label: "Top left" },
  { key: "top-right", label: "Top right" },
  { key: "bottom-left", label: "Bottom left" },
  { key: "bottom-right", label: "Bottom right" },
];

/** The reference under a verse, as the church sets it (Design → Scripture → Text). Unset parts: as it always was. */
export interface ReferenceStyle {
  /** The book, chapter and verse. Unset: the accent colour. */
  color?: string;
  /** The translation's name. Unset: the text colour, a little see-through. */
  translationColor?: string;
  /** Size, as a multiple of the usual (0.6 to 2). */
  scale: number;
  place: ReferencePlace;
}
export const DEFAULT_REFERENCE: ReferenceStyle = { scale: 1, place: "below" };

export interface DisplayTheme {
  /** The ready-made theme it started from, for the picker. */
  preset: string;
  background: Background;
  /** Darkens the background behind the words, 0 to 0.8. */
  dim: number;
  font: FontKey;
  /** Text size, as a multiple of the automatic size (0.7 to 1.4). */
  scale: number;
  textColor: string;
  /** Verse numbers and the reference line. */
  accentColor: string;
  align: "center" | "left";
  position: "top" | "middle" | "bottom";
  /** A soft shadow under the words, for busy backgrounds. */
  shadow: boolean;
  uppercase: boolean;
  /** How new lyrics come in (songs only; scripture ignores it). */
  transition: LyricTransition;
  /** The livestream lower third. */
  lower: LowerThird;
  /**
   * Songs only, full screen: "neon" sets each line's last word large in a
   * tall display face, white to electric blue with a glow and a reflection,
   * the words before it small above, arriving with a short glitch. Unset:
   * the standard lyrics.
   */
  style?: "neon";
  /**
   * Scripture's transition (Design → Scripture → Transition), its own: the
   * old `transition` was saved as "drop" on scripture without anyone seeing
   * it. Unset: none, the verses change at once.
   */
  verseTransition?: LyricTransition;
  /** Neon's font (Text → Font while Neon is the theme). Unset: NEON_FONT. */
  neonFont?: FontKey;
  /** Scripture's reference line. Unset: DEFAULT_REFERENCE. */
  reference?: ReferenceStyle;
}

export interface DisplaySettings {
  scripture: DisplayTheme;
  songs: DisplayTheme;
  /** Text slides, countdowns and clocks (the Slides console). */
  slides: DisplayTheme;
}

/** The looks, in the order the editor lists them. */
export const LOOKS: { key: keyof DisplaySettings; label: string }[] = [
  { key: "scripture", label: "Scripture" },
  { key: "songs", label: "Songs" },
  { key: "slides", label: "Slides" },
];

/**
 * `sub`: the weight the slide's other text takes in the same face (the
 * reference, verse numbers, headings, credits). Without it they're in the
 * app's own sans-serif.
 */
export const FONTS: { key: FontKey; label: string; family: string; weight: number; sub?: number }[] = [
  // The screens' own face: ExtraBold for the words, Bold for the rest.
  { key: "inter", label: "Inter", family: "var(--font-inter-face), system-ui, sans-serif", weight: 800, sub: 700 },
  { key: "serif", label: "Serif (Source Serif)", family: "var(--font-source-serif-face), Georgia, serif", weight: 500 },
  { key: "sans", label: "Clean (Geist)", family: "var(--font-ui), system-ui, sans-serif", weight: 600 },
  { key: "bold", label: "Bold (Montserrat)", family: "var(--font-bold-face), system-ui, sans-serif", weight: 800 },
  { key: "elegant", label: "Elegant (Playfair)", family: "var(--font-elegant-face), Georgia, serif", weight: 600 },
  { key: "tall", label: "Tall (Bebas Neue)", family: 'var(--font-neon-face), "Bebas Neue", Impact, sans-serif', weight: 400 },
  { key: "classic", label: "Classic (Cinzel)", family: "var(--font-classic-face), Georgia, serif", weight: 700 },
  // A script: for a word or two, large ("Welcome", "Celebrating you"), never a verse or lyrics to read.
  { key: "script", label: "Script (Great Vibes)", family: 'var(--font-script-face), "Brush Script MT", cursive', weight: 400 },
  { key: "display", label: "Display (DM Serif)", family: "var(--font-display-face), Georgia, serif", weight: 400 },
  { key: "season", label: "Season (Season Serif)", family: "var(--font-serif-face), Georgia, serif", weight: 500 },
];

/** The song themes (Design → Song Lyrics → Theme): Classic, the lines as set under Text, or Neon. */
export const SONG_THEMES: { key: DisplayTheme["style"]; name: string }[] = [
  { key: undefined, name: "Classic" },
  { key: "neon", name: "Neon" },
];
/** Neon's font until the church picks another under Text. */
export const NEON_FONT: FontKey = "tall";

const base: Omit<DisplayTheme, "preset" | "background"> = {
  dim: 0,
  font: "inter",
  scale: 1,
  textColor: "#ffffff",
  accentColor: "#1ed760",
  align: "center",
  position: "middle",
  shadow: false,
  uppercase: false,
  transition: "drop",
  lower: DEFAULT_LOWER,
};

/** Ready-made looks. "classic" is how the projector has always looked. */
export const PRESETS: { id: string; name: string; theme: DisplayTheme }[] = [
  { id: "classic", name: "Classic", theme: { ...base, preset: "classic", background: { type: "color", color: "#000000" } } },
  {
    id: "bold",
    name: "Bold",
    theme: { ...base, preset: "bold", background: { type: "color", color: "#000000" }, accentColor: "#ffffff", scale: 1.05 },
  },
  {
    id: "midnight",
    name: "Midnight",
    theme: { ...base, preset: "midnight", background: { type: "gradient", from: "#0b1a3a", to: "#020617", angle: 160 }, font: "sans", accentColor: "#7dd3fc" },
  },
  {
    id: "sunrise",
    name: "Sunrise",
    theme: { ...base, preset: "sunrise", background: { type: "gradient", from: "#7c2d12", to: "#1c0a05", angle: 170 }, font: "elegant", accentColor: "#fdba74", shadow: true },
  },
  {
    id: "forest",
    name: "Forest",
    theme: { ...base, preset: "forest", background: { type: "gradient", from: "#14532d", to: "#03140a", angle: 160 }, font: "bold", accentColor: "#86efac", shadow: true },
  },
  {
    id: "royal",
    name: "Royal",
    theme: { ...base, preset: "royal", background: { type: "gradient", from: "#4c1d95", to: "#0f0520", angle: 150 }, font: "bold", accentColor: "#e9d5ff", shadow: true },
  },
  {
    id: "paper",
    name: "Paper",
    theme: { ...base, preset: "paper", background: { type: "color", color: "#f5f1e8" }, textColor: "#1c1917", accentColor: "#b45309" },
  },
];

/**
 * One-click gradients in the editor ("to right" is 90°). The live list is the
 * shared_gradients table, managed on the admin site; these seeded it and stand
 * in when it can't be read.
 */
export const GRADIENTS: { name: string; from: string; to: string; angle: number }[] = [
  { name: "Sunburst", from: "#ffc500", to: "#c21500", angle: 90 },
  { name: "Olive", from: "#999966", to: "#666600", angle: 90 },
  { name: "Crimson", from: "#7a2828", to: "#a73737", angle: 90 },
  { name: "Deep sea", from: "#182848", to: "#4b6cb7", angle: 90 },
  { name: "Plum", from: "#480048", to: "#c04848", angle: 90 },
  { name: "Midnight", from: "#0b1a3a", to: "#020617", angle: 160 },
  { name: "Forest", from: "#14532d", to: "#03140a", angle: 160 },
  { name: "Royal", from: "#4c1d95", to: "#0f0520", angle: 150 },
];

/**
 * The shared library's videos every church starts with (backgrounds table,
 * shared): "Fadedlights" behind scripture, "Abstract colorful dot wave"
 * behind lyrics.
 */
const SHARED_VIDEO = "https://res.cloudinary.com/dnm98oah2/video/upload/q_auto,w_1920,c_limit/scriptures/backgrounds/shared";
export const DEFAULT_SCRIPTURE_VIDEO = `${SHARED_VIDEO}/kp5hutfxdth3tzitfgc8.mp4`;
export const DEFAULT_LYRICS_VIDEO = `${SHARED_VIDEO}/o8mstaj9umuv7dekq9vx.mp4`;

export const DEFAULT_DISPLAY: DisplaySettings = {
  scripture: { ...PRESETS[0].theme, preset: "custom", background: { type: "video", url: DEFAULT_SCRIPTURE_VIDEO } },
  // Neon lyrics by default (the lower thirds keep the standard words).
  songs: { ...PRESETS[1].theme, preset: "custom", background: { type: "video", url: DEFAULT_LYRICS_VIDEO }, style: "neon", lower: DEFAULT_LOWER_SONGS },
  slides: { ...PRESETS[0].theme },
};

// ---------------------------------------------------------------------------
// Settings come from the database and travel to an unauthenticated page, so
// everything is checked: colours are hex, numbers are clamped, and pictures
// and videos must come from this app's own storage.

const HEX = /^#[0-9a-f]{6}$/i;
const color = (v: unknown, fallback: string) => (typeof v === "string" && HEX.test(v) ? v : fallback);
const clamp = (v: unknown, lo: number, hi: number, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback);

const TEMPLATE_PICTURE = /^\/templates\/[a-z0-9-]+\/[a-z0-9-]+\.(?:jpg|png)$/;

/** Whether a background file URL is one of this app's uploads (or a public template's picture). */
export function isOwnMedia(url: unknown): url is string {
  // The public templates' own pictures, served by this app (lib/slides/templates.ts).
  if (typeof url === "string" && TEMPLATE_PICTURE.test(url)) return true;
  const cloud = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  if (typeof url !== "string" || !cloud) return false;
  // This account's Cloudinary, delivered from the backgrounds folder (after
  // any size and quality settings in the path). An imported presentation's
  // page ends in .jpg, after the PowerPoint's own extension when it was one
  // (lib/cloudinary.ts pageUrl). An imported slide's words are cut from a
  // page as a see-through .png: a second step of settings (the crop).
  const root = new RegExp(
    `^https://res\\.cloudinary\\.com/${cloud.replace(/[^\w-]/g, "")}/(image|video)/upload/(?:[\\w,]+/){0,2}scriptures/backgrounds/[\\w-]+/[\\w-]+(\\.mp4|(\\.(?:${OFFICE_SLIDES.join("|")}))?\\.(?:jpg|png))?$`,
  );
  return root.test(url);
}

function cleanBackground(v: unknown, fallback: Background): Background {
  const b = (v ?? {}) as Record<string, unknown>;
  if (b.type === "color") return { type: "color", color: color(b.color, "#000000") };
  if (b.type === "gradient") {
    const g = { type: "gradient" as const, from: color(b.from, "#000000"), to: color(b.to, "#000000"), angle: clamp(b.angle, 0, 360, 160) };
    return b.animate === true ? { ...g, animate: true } : g;
  }
  if ((b.type === "image" || b.type === "video") && isOwnMedia(b.url)) return { type: b.type, url: b.url };
  return fallback;
}

/** A lower third's band, if it has a valid one: a picture from this app's storage. */
function cleanBand(v: unknown): { band?: LowerBand } {
  const b = cleanBackground(v, { type: "color", color: "#000000" });
  return b.type === "image" ? { band: b } : {};
}

export function cleanTheme(v: unknown, fallback: DisplayTheme): DisplayTheme {
  if (!v || typeof v !== "object") return fallback;
  const t = v as Record<string, unknown>;
  return {
    preset: typeof t.preset === "string" ? t.preset.slice(0, 40) : "custom",
    background: cleanBackground(t.background, fallback.background),
    dim: clamp(t.dim, 0, 0.8, fallback.dim),
    font: FONTS.some((f) => f.key === t.font) ? (t.font as FontKey) : fallback.font,
    scale: clamp(t.scale, 0.7, 1.4, fallback.scale),
    textColor: color(t.textColor, fallback.textColor),
    accentColor: color(t.accentColor, fallback.accentColor),
    align: t.align === "left" ? "left" : "center",
    position: t.position === "top" || t.position === "bottom" ? t.position : "middle",
    shadow: t.shadow === true,
    uppercase: t.uppercase === true,
    transition: TRANSITIONS.some((x) => x.key === t.transition) ? (t.transition as LyricTransition) : (fallback.transition ?? "drop"),
    lower: cleanLower(t.lower, fallback.lower),
    // Ember (removed 2026-12-19) carries on as Neon, its layout.
    ...((t.style === "neon" || t.style === "ember") && { style: "neon" as const }),
    ...(FONTS.some((f) => f.key === t.neonFont) && { neonFont: t.neonFont as FontKey }),
    ...(TRANSITIONS.some((x) => x.key === t.verseTransition) && { verseTransition: t.verseTransition as LyricTransition }),
    ...(t.reference && typeof t.reference === "object" ? { reference: cleanReference(t.reference) } : {}),
  };
}

/** A reference style as saved, with the usual for anything missing or out of range. */
function cleanReference(v: unknown): ReferenceStyle {
  const r = (v ?? {}) as Record<string, unknown>;
  return {
    ...(typeof r.color === "string" && { color: color(r.color, "#ffffff") }),
    ...(typeof r.translationColor === "string" && { translationColor: color(r.translationColor, "#ffffff") }),
    scale: clamp(r.scale, 0.6, 2, 1),
    place: REFERENCE_PLACES.some((p) => p.key === r.place) ? (r.place as ReferencePlace) : "below",
  };
}

/** A lower third as saved, with this kind's default for anything missing or out of range. */
function cleanLower(v: unknown, fallback: LowerThird = DEFAULT_LOWER): LowerThird {
  const l = (v ?? {}) as Record<string, unknown>;
  return {
    position: l.position === "top" || l.position === "bottom" ? l.position : fallback.position,
    align: l.align === "left" || l.align === "center" || l.align === "right" ? l.align : fallback.align,
    color: color(l.color, fallback.color),
    scale: clamp(l.scale, 0.7, 1.6, fallback.scale),
    uppercase: typeof l.uppercase === "boolean" ? l.uppercase : fallback.uppercase,
    width: Math.round(clamp(l.width, 30, 100, fallback.width)),
    height: Math.round(clamp(l.height, 15, 60, fallback.height)),
    // On unless turned off: looks saved before it existed get it too.
    shadow: l.shadow !== false,
    ...cleanBand(l.band),
  };
}

/** The current look if nothing changed, so a repeated message doesn't send the slide again. */
export const sameDisplay = (now: DisplaySettings, next: DisplaySettings) => (JSON.stringify(now) === JSON.stringify(next) ? now : next);

export function cleanDisplay(v: unknown): DisplaySettings {
  const d = (v ?? {}) as Record<string, unknown>;
  return {
    scripture: cleanTheme(d.scripture, DEFAULT_DISPLAY.scripture),
    songs: cleanTheme(d.songs, DEFAULT_DISPLAY.songs),
    // Until a church sets a look for its slides, they wear its scripture look, as they always have.
    slides: cleanTheme(d.slides ?? d.scripture, DEFAULT_DISPLAY.slides),
  };
}

/** The CSS for a background, for colours and gradients. */
export function backgroundCss(b: Background): string {
  if (b.type === "color") return b.color;
  if (b.type === "gradient") return `linear-gradient(${b.angle}deg, ${b.from}, ${b.to})`;
  return "#000000";
}
