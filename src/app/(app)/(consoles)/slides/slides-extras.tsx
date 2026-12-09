"use client";

// The Slides console's small parts: names and pictures of a slide, the
// picture transition picker, the announcement button in the sidebar, Up next
// while presenting, and the drop line while dragging.

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Megaphone } from "lucide-react";
import { SIDE_ACTIONS_ID, SIDE_BUTTON, SideLabel } from "../../header";
import type { DisplaySettings } from "@/lib/display/theme";
import { canvasPictures, canvasWords, pageSteps, TRANSITIONS, type Transition, type TransitionEffect, type TransitionSpeed } from "@/lib/slides/canvas";
import { Cover } from "./slide-parts";
import { canvasOf, type SavedSlide } from "./saved-slides";

/** The pictures of a slide, as the projector loads them. */
export const picturesOf = (s: SavedSlide): string[] => (s.kind === "canvas" ? canvasPictures(canvasOf(s)) : s.kind === "image" ? (s.images?.length ? s.images.map((i) => i.url) : s.image_url ? [s.image_url] : []) : []);

export const nameOf = (s: SavedSlide) =>
  s.title ||
  (s.kind === "canvas" ? canvasWords(canvasOf(s)) || "Designed slide" : "") || (s.kind === "image" ? "Picture" : s.kind === "video" || s.kind === "local_video" ? "Video" : s.kind === "countdown" ? "Countdown" : s.kind === "clock" ? "Clock" : s.body.split("\n").find((l) => l.trim()) || "Text slide");


export const EFFECT_NAMES: Record<TransitionEffect, string> = { none: "None", fade: "Fade", push: "Push", zoom: "Zoom", wipe: "Wipe" };

/** How a picture slide comes onto the screen: the effect, and how quickly. */
export function PictureTransition({ value, onChange }: { value: Transition | null; onChange: (t: Transition) => void }) {
  const t = value ?? { effect: "fade" as const, speed: "medium" as const };
  const pill = "h-8 rounded-full bg-surface-2 px-2.5 text-xs font-semibold outline-none ring-1 ring-line focus-visible:ring-2 focus-visible:ring-ink/70 disabled:opacity-50";
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted">
      Transition
      <select aria-label="Transition" value={t.effect} onChange={(e) => onChange({ ...t, effect: e.target.value as TransitionEffect })} className={pill}>
        {TRANSITIONS.map((x) => (
          <option key={x} value={x}>
            {EFFECT_NAMES[x]}
          </option>
        ))}
      </select>
      <select aria-label="Transition speed" value={t.speed} disabled={t.effect === "none"} onChange={(e) => onChange({ ...t, speed: e.target.value as TransitionSpeed })} className={pill}>
        <option value="fast">Fast</option>
        <option value="medium">Medium</option>
        <option value="slow">Slow</option>
      </select>
    </span>
  );
}

/**
 * While an announcement is scrolling across the screens: a round green button
 * in the sidebar, seen from every console, to take it down from anywhere.
 */
export function AnnouncementsSideButton({ onStop }: { onStop: () => void }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the sidebar's slot exists only once the page is in the browser
  useEffect(() => setSlot(document.getElementById(SIDE_ACTIONS_ID)), []);
  if (!slot) return null;
  return createPortal(
    <button type="button" aria-label="Take the announcement down" onClick={onStop} className={`${SIDE_BUTTON} bg-accent-fill text-on-accent shadow-card hover:brightness-105`}>
      <Megaphone size={17} className="motion-safe:animate-pulse" />
      <SideLabel icon={<Megaphone size={18} />} label="Take announcement down" />
    </button>,
    slot,
  );
}

/** When a presentation was last changed: its latest slide's change (0 when none is known). */
export function editedAt(slides: SavedSlide[]): number {
  return slides.reduce((n, x) => Math.max(n, x.updated_at ? Date.parse(x.updated_at) || 0 : 0), 0);
}

/** "just now", "5 min ago", "3 hours ago", "2 days ago", then the date. */
export function timeAgo(at: number, now = Date.now()): string {
  const s = Math.max(0, (now - at) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86_400) {
    const h = Math.floor(s / 3600);
    return `${h} hour${h === 1 ? "" : "s"} ago`;
  }
  if (s < 7 * 86_400) {
    const d = Math.floor(s / 86_400);
    return `${d} day${d === 1 ? "" : "s"} ago`;
  }
  return new Date(at).toLocaleDateString("en", { day: "numeric", month: "short" });
}

/** While presenting, beside the notes: what Next brings (the slide's next click, or the next slide, small). */
export function UpNext({ slide, step, next, theme }: { slide: SavedSlide; step: number; next?: SavedSlide; theme: DisplaySettings["slides"] }) {
  const clicks = slide.kind === "canvas" ? pageSteps(canvasOf(slide)) : 0;
  const click = step < clicks ? step + 1 : 0;
  return (
    <section aria-label="Up next" className="w-40 shrink-0 card p-2">
      <p className="console-label px-0.5 pb-1.5 text-muted">{click ? `Next: click ${click} of ${clicks}` : next ? "Up next" : "Last slide"}</p>
      {!click && next && (
        <div className="relative aspect-video overflow-hidden rounded-md bg-black ring-1 ring-line">
          <Cover slide={next} theme={theme} />
        </div>
      )}
      {!click && next && <p className="mt-1.5 truncate px-0.5 text-xs text-muted">{nameOf(next)}</p>}
    </section>
  );
}

/** Where a dragged slide will land: a bright line with a dot at its start. */
export function DropLine({ edge }: { edge: "top" }) {
  return (
    <span aria-hidden className={`pointer-events-none absolute right-1 left-5 z-10 flex items-center ${edge === "top" ? "-top-[4px]" : ""}`}>
      <span className="h-2 w-2 shrink-0 rounded-full bg-accent-fill ring-2 ring-surface" />
      <span className="h-0.5 flex-1 rounded-full bg-accent-fill" />
    </span>
  );
}
