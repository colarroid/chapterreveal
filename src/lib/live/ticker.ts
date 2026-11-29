// Announcements: long text scrolling across a band on the screens, like a
// news ticker, over whatever else is showing. A church keeps its
// announcements (the words and how the band looks) and puts one up at a time
// (migration 0089: announcements, and screens.ticker for the one up).
//
// What arrives from outside (the database, a screen's payload) goes through
// cleanTicker / cleanLook, which keep only what they know: plain colours, a
// picture from this app's own storage, and settings in range.

export interface TickerLook {
  /** Where the band sits on the projector. */
  position: "top" | "bottom";
  /** Also on the livestream outputs, along the bottom in place of the lower third while it's up. */
  lower: boolean;
  /** How fast the words cross, 1 (slowest) to 10 (paceRate). */
  pace: number;
  size: "small" | "medium" | "large";
  /** The words. */
  color: string;
  /** The band, behind the words. */
  background: string;
  /** A picture filling the band (the church's own upload), over its colour. */
  image?: string;
  /** Cloudinary's name for it, to delete it when it's no longer used. */
  public_id?: string;
}

/** An announcement on the screens: its words, how it looks, and when it went up. */
export interface Ticker extends TickerLook {
  /** The announcement it is. */
  id: string;
  text: string;
  /** When it went up (the newest wins). */
  at: number;
}

export const DEFAULT_LOOK: TickerLook = { position: "bottom", lower: true, pace: 5, size: "medium", color: "#ffffff", background: "#111111" };

/** The most an announcement says. */
export const MAX_TEXT = 5000;

/**
 * How fast the words cross at a pace, as a share of the screen's width each
 * second (the same on any screen). 10, the fastest, is 0.02 (about 38 px a
 * second across a 1920-wide screen: the slowest before, still too quick to
 * read in a room); 1 is a twelfth of that (about 3 px a second: asked for
 * slower again, 2026-11-29), the steps between even.
 */
export const paceRate = (pace: number) => 0.02 / 12 ** ((MAX_PACE - Math.min(MAX_PACE, Math.max(MIN_PACE, pace))) / 9);
export const MIN_PACE = 1;
export const MAX_PACE = 10;
/** What a pace feels like, for the console. */
export const paceName = (pace: number) => (pace <= 2 ? "Very slow" : pace <= 4 ? "Slow" : pace <= 6 ? "Steady" : pace <= 8 ? "Brisk" : "Fast");
/** Announcements saved before the pace (slow, medium, fast), on the new scale: slower, as asked. */
const OLD_SPEED: Record<string, number> = { slow: 4, medium: 5, fast: 7 };
/** The band's height, as a share of the screen's height. */
export const BAND: Record<TickerLook["size"], number> = { small: 0.065, medium: 0.085, large: 0.11 };

const HEX = /^#[0-9a-f]{6}$/i;
const colour = (v: unknown, fallback: string) => (typeof v === "string" && HEX.test(v) ? v.toLowerCase() : fallback);
const pick = <T extends string>(v: unknown, from: readonly T[], fallback: T): T => (from.includes(v as T) ? (v as T) : fallback);

/** An announcement's look from anywhere, with only what it may hold. */
export function cleanLook(raw: unknown, media: (url: unknown) => boolean): TickerLook {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const image = media(o.image) ? (o.image as string) : undefined;
  return {
    position: pick(o.position, ["top", "bottom"] as const, DEFAULT_LOOK.position),
    lower: typeof o.lower === "boolean" ? o.lower : DEFAULT_LOOK.lower,
    pace: typeof o.pace === "number" && Number.isFinite(o.pace) ? Math.round(Math.min(MAX_PACE, Math.max(MIN_PACE, o.pace))) : typeof o.speed === "string" && o.speed in OLD_SPEED ? OLD_SPEED[o.speed] : DEFAULT_LOOK.pace,
    size: pick(o.size, ["small", "medium", "large"] as const, DEFAULT_LOOK.size),
    color: colour(o.color, DEFAULT_LOOK.color),
    background: colour(o.background, DEFAULT_LOOK.background),
    ...(image && { image }),
    ...(image && typeof o.public_id === "string" && o.public_id.length < 300 && { public_id: o.public_id }),
  };
}

/** The announcement up on the screens, from anywhere; null when there's none (or nothing to say). */
export function cleanTicker(raw: unknown, media: (url: unknown) => boolean): Ticker | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  // Its lines kept: they cross the band apart, as the console's preview shows (oneLine).
  const text = typeof o.text === "string" ? o.text.trim().slice(0, MAX_TEXT) : "";
  if (!oneLine(text) || typeof o.id !== "string" || o.id.length > 64) return null;
  return { ...cleanLook(o, media), id: o.id, text, at: typeof o.at === "number" && Number.isFinite(o.at) ? o.at : 0 };
}

/** The words as one line, the way they cross the band (new lines become a gap). */
export const oneLine = (text: string) => text.replace(/\s*\n+\s*/g, "   •   ").replace(/\s+/g, " ").trim();

/** The first few words, as a name: cut at a word, with an ellipsis when there's more. */
export function shortTitle(words: string, max = 40): string {
  if (words.length <= max) return words;
  const cut = words.slice(0, max + 1);
  const at = cut.lastIndexOf(" ");
  return `${(at > max * 0.5 ? cut.slice(0, at) : words.slice(0, max)).replace(/[\s,.;:!?-]+$/, "")}…`;
}
