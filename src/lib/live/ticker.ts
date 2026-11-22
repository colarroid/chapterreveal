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
  speed: "slow" | "medium" | "fast";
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

export const DEFAULT_LOOK: TickerLook = { position: "bottom", lower: true, speed: "medium", size: "medium", color: "#ffffff", background: "#111111" };

/** The most an announcement says. */
export const MAX_TEXT = 2000;

/** How fast the words cross: a share of the screen's width each second. */
export const SPEED: Record<TickerLook["speed"], number> = { slow: 0.07, medium: 0.11, fast: 0.17 };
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
    speed: pick(o.speed, ["slow", "medium", "fast"] as const, DEFAULT_LOOK.speed),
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
