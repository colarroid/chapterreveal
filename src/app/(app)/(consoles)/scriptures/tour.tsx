"use client";

// The guide for a church's first service: a few bubbles, one at a time, each
// pointing at the real control it's about (the microphone, Test mic,
// Project, Start, the verse search), with the rest of the console still in
// view and usable. Shown in Scriptures until the church has run a service,
// once per person on this computer (Skip or Done ends it). It can be opened
// again from the keyboard shortcuts list (shortcuts.tsx). Each control is
// found by its data-tour name; a step whose control isn't on screen just
// isn't shown.

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";

const STEPS = [
  { target: "mic", title: "Choose your sound", body: "Pick the microphone, or the sound desk's feed, that hears the pastor. The bar fills as it hears sound." },
  { target: "test-mic", title: "Check it's hearing", body: "Press Test mic and speak. The circle above moves when sound comes in." },
  { target: "project", title: "Open the projector", body: "It opens the screen in a new window. Drag it onto the projector and it fills the screen." },
  { target: "links", title: "Livestreaming too?", body: "Screen links has the projector's link, and links for vMix or OBS to put the verses on your livestream. It opens Settings in a new tab." },
  { target: "design", title: "Make it look like your church", body: "Design changes the background, the font and the colours of the verses, on the screen and on the livestream." },
  { target: "start", title: "Start when the service starts", body: "ReedArk listens and suggests each verse as it's preached. Turn on Live (L) to put it on the screen." },
  { target: "search", title: "Or find a verse yourself", body: "Type a reference like John 3 16, or words from the verse. Press / from anywhere to come here." },
] as const;

/** Opens the guide again (the keyboard shortcuts list). */
export const TOUR_EVENT = "reedark:tour";
const seenKey = (userId: string) => `reedark.tour.scriptures:${userId}`;
const BUBBLE_W = 300;
const GAP = 12;
const EDGE = 12;

/** The control's box when it's on screen (the other consoles' copies are hidden). */
function find(target: string): DOMRect | null {
  for (const el of document.querySelectorAll(`[data-tour="${target}"]`)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return r;
  }
  return null;
}

/**
 * `ready`: the console is set up (the Bible loaded), so it can start.
 * `active`: Scriptures is the console on screen; on another, it waits.
 * `started`: the service has started; the guide closes.
 */
export function ConsoleTour({ churchId, userId, ready, active, started }: { churchId: string; userId: string; ready: boolean; active: boolean; started: boolean }) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const [box, setBox] = useState<DOMRect | null>(null);

  // First time only: a church that hasn't run a service, a person who hasn't seen it here.
  useEffect(() => {
    if (!ready) return;
    let seen = false;
    try {
      seen = localStorage.getItem(seenKey(userId)) === "1";
    } catch {}
    if (seen) return;
    let live = true;
    void supabaseBrowser()
      .from("services")
      .select("id", { count: "exact", head: true })
      .eq("church_id", churchId)
      .then(({ count, error }) => {
        if (live && !error && count === 0) setOpen(true);
      });
    return () => {
      live = false;
    };
  }, [ready, churchId, userId]);

  // And whenever it's asked for again.
  useEffect(() => {
    const again = () => {
      setAt(0);
      setOpen(true);
    };
    window.addEventListener(TOUR_EVENT, again);
    return () => window.removeEventListener(TOUR_EVENT, again);
  }, []);

  // The service started: the guide has done its job.
  if (open && started) setOpen(false);

  const close = () => {
    setOpen(false);
    try {
      localStorage.setItem(seenKey(userId), "1");
    } catch {}
  };

  // Follows the control as the page moves or resizes; skips a step whose control isn't there.
  useEffect(() => {
    if (!open || !active) return;
    const place = () => {
      let i = at;
      while (i < STEPS.length && !find(STEPS[i].target)) i++;
      if (i >= STEPS.length) return close();
      if (i !== at) return setAt(i);
      const r = find(STEPS[i].target);
      setBox((b) => (b && r && b.x === r.x && b.y === r.y && b.width === r.width && b.height === r.height ? b : r));
    };
    place();
    const timer = setInterval(place, 250);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      clearInterval(timer);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("keydown", onKey, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- close only writes state and storage
  }, [open, at, active]);

  if (!open || !active || !box) return null;
  const step = STEPS[at];
  const shown = STEPS.filter((s, i) => i === at || find(s.target));
  const number = shown.indexOf(step) + 1;
  const last = !STEPS.slice(at + 1).some((s) => find(s.target));
  const back = (() => {
    for (let i = at - 1; i >= 0; i--) if (find(STEPS[i].target)) return i;
    return -1;
  })();

  // Below the control when there's room, else above; centred on it, inside the window.
  const below = box.bottom + GAP + 170 < window.innerHeight;
  const left = Math.min(Math.max(EDGE, box.left + box.width / 2 - BUBBLE_W / 2), window.innerWidth - BUBBLE_W - EDGE);
  const arrow = Math.min(Math.max(16, box.left + box.width / 2 - left), BUBBLE_W - 16);
  const pad = 6;

  return createPortal(
    // The app's dark look, wherever the page sets it.
    <div className="console-dark contents">
      {/* The control, lit; the page around it dimmed a little, and still usable. */}
      <div
        aria-hidden
        className="pointer-events-none fixed z-[60] rounded-xl ring-2 ring-accent-fill transition-all duration-200"
        style={{ left: box.left - pad, top: box.top - pad, width: box.width + pad * 2, height: box.height + pad * 2, boxShadow: "0 0 0 9999px rgba(0,0,0,0.45)" }}
      />
      <div
        role="dialog"
        aria-label={step.title}
        className="fixed z-[61] rounded-xl bg-menu p-4 text-left text-ink shadow-pop ring-1 ring-line-strong"
        style={{ left, width: BUBBLE_W, ...(below ? { top: box.bottom + pad + GAP } : { bottom: window.innerHeight - box.top + pad + GAP }) }}
      >
        <span
          aria-hidden
          className={`absolute h-3 w-3 rotate-45 bg-menu ${below ? "-top-1.5 border-t border-l" : "-bottom-1.5 border-r border-b"} border-line-strong`}
          style={{ left: arrow - 6 }}
        />
        <div className="flex items-start gap-2">
          <p className="min-w-0 flex-1 text-sm font-semibold">{step.title}</p>
          <button type="button" aria-label="Close the guide" onClick={close} className="-mt-1 -mr-1 grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-ink">
            <X size={14} />
          </button>
        </div>
        <p className="mt-1 text-sm leading-snug text-muted">{step.body}</p>
        <div className="mt-3 flex items-center gap-2">
          <span className="text-xs text-faint tabular-nums">
            {number} of {shown.length}
          </span>
          <button type="button" onClick={close} className="ml-auto h-8 rounded-md px-2.5 text-xs font-medium text-muted hover:text-ink">
            Skip
          </button>
          {back >= 0 && (
            <button type="button" onClick={() => setAt(back)} className="h-8 rounded-md bg-surface-2 px-3 text-xs font-semibold hover:bg-surface-3">
              Back
            </button>
          )}
          <button type="button" onClick={() => (last ? close() : setAt(at + 1))} className="h-8 rounded-md bg-accent-fill px-3 text-xs font-semibold text-on-accent hover:brightness-105">
            {last ? "Done" : "Next"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
