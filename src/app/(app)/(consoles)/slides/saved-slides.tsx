"use client";

// A saved slide and presentation as stored, and turning one into what the screens show.

import { parseTimer, timerUntil } from "@/lib/slides/timer";
import type { Slide } from "@/lib/scripture/bible";
import { forScreens, resolveCountdowns, type Transition } from "@/lib/slides/canvas";
import { parseLocalVideo } from "@/lib/slides/local-video";
import { parseCanvas, type CanvasDoc } from "@/lib/slides/canvas";
import { isOwnMedia } from "@/lib/display/theme";

/** A named set of slides ("Sunday announcements"), migration 0033. */
export interface SlideDeck {
  id: string;
  name: string;
  position: number;
}

/**
 * Quick slides: always there, no presentation to make first. A text, a picture
 * or a countdown goes up straight away; it's kept here (the slides with no
 * presentation) and can be moved into one later.
 */
export const QUICK: SlideDeck = { id: "quick", name: "Quick slides", position: -1 };
export const isQuick = (d: SlideDeck | null) => d?.id === QUICK.id;

export interface SavedSlide {
  /** The presentation it's in. */
  deck_id: string | null;
  id: string;
  kind: "text" | "image" | "video" | "countdown" | "clock" | "local_video" | "canvas";
  title: string;
  body: string;
  image_url: string | null;
  /** Picture slides: their pictures, side by side on screen. */
  images?: { url: string; public_id: string }[];
  position: number;
  /** Free plan: when a picture or video slide is removed. */
  expires_at?: string | null;
  /** Picture slides: full height (the default) or full width on screen. */
  fit?: "height" | "width";
  /** Text slides: the title shows on screen as a heading above the lines. */
  heading?: boolean;
  /** Canvas slides: the page as designed (lib/slides/canvas.ts, migration 0088). */
  canvas?: unknown;
  /** When it was last changed (the presentations show their latest). */
  updated_at?: string;
  /** Speaker notes, on any slide but a designed one (that keeps them in its page). Migration 0090. */
  notes?: string;
  /** Picture slides: how it comes onto the screen (an imported PowerPoint's own). Null: a gentle fade. Migration 0099. */
  transition?: Transition | null;
  /** The part of the service it's offered for, set by hand; "none": never. Migration 0130; lib/slides/parts.ts. */
  moment?: string | null;
}
export const isTimer = (s: SavedSlide): s is SavedSlide & { kind: "countdown" | "clock" } => s.kind === "countdown" || s.kind === "clock";

/** What goes to the screen for a saved slide. A countdown counts to an instant worked out now. */
export function toSlide(s: SavedSlide, step = 0): Slide {
  // Each countdown on the page counts to a moment worked out now, like a countdown slide.
  // `step`: which click of its builds is showing.
  if (s.kind === "canvas") return { kind: "canvas", canvas: resolveCountdowns(forScreens(canvasOf(s)), Date.now(), (l, now) => timerUntil({ mode: l.mode, time: l.time, minutes: l.minutes, message: "", after: "" }, now)), ...(step > 0 && { step }), label: s.title, translation: "", lines: [] };
  if (isLocal(s)) {
    const v = parseLocalVideo(s.body);
    return { kind: "video", local: s.id, muted: v.muted, end: v.end, label: s.title, translation: "", lines: [] };
  }
  if (isMedia(s)) {
    return { kind: s.kind, image: s.image_url ?? "", images: s.images?.map((i) => i.url), fit: s.fit === "width" ? "width" : "height", ...(s.kind === "image" && s.transition && { transition: s.transition }), label: s.title, translation: "", lines: [] };
  }
  if (isTimer(s)) {
    const t = parseTimer(s.body);
    return { kind: s.kind, label: s.title, translation: "", lines: [], message: t.message, after: t.after, until: s.kind === "countdown" ? timerUntil(t) : undefined };
  }
  return { kind: "text", label: s.title, heading: s.heading && s.title.trim() ? s.title.trim() : undefined, translation: "", lines: s.body.split("\n").filter((l) => l.trim()).map((text) => ({ verse: 0, text })) };
}

/** Slides with a file: they count against the Free plan and expire on it. */
export const isMedia = (s: SavedSlide): s is SavedSlide & { kind: "image" | "video" } => s.kind === "image" || s.kind === "video";
/** A video played from the computer (migration 0044): no file stored, so not media. */
export const isLocal = (s: SavedSlide) => s.kind === "local_video";

/** A canvas slide's page, read safely (only this app's own pictures). */
export const canvasOf = (s: SavedSlide): CanvasDoc => parseCanvas(s.canvas, isOwnMedia);
