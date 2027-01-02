"use client";

// The getting-started guides, one for each console: a few bubbles, one at a
// time, each pointing at the real control it's about, with the rest of the
// console still in view and usable. Each person sees each console's guide
// once, the first time they open that console (Scriptures, Song Lyrics or
// Slides), every church, new or not. Done finishes this console's; Skip ends
// them all, in every console. Either is kept on the person's account, so
// another computer doesn't show it again. Started mid-guide, a service closes it, and
// it comes back next time until it's finished. Each can be opened again from
// the keyboard shortcuts list (shortcuts.tsx). Each control is found by its
// data-tour name; a step whose control isn't on screen isn't shown.

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { supabaseBrowser } from "@/lib/supabase/client";

export type GuideId = "scriptures" | "songs" | "slides";
interface Step {
  target: string;
  title: string;
  body: string;
}

const PROJECT: Step = { target: "project", title: "Open the projector", body: "It opens the screen in a new window. Drag it onto the projector and it fills the screen." };
const LINKS: Step = { target: "links", title: "Livestreaming too?", body: "Screen links has the projector's link, and links for vMix or OBS to put the words on your livestream. It opens Settings in a new tab." };
const TEST_MIC: Step = { target: "test-mic", title: "Check it's hearing", body: "Press Test mic and speak. The circle above moves when sound comes in." };

const STEPS: Record<GuideId, Step[]> = {
  scriptures: [
    { target: "mic", title: "Choose your sound", body: "Pick the microphone, or the sound desk's feed, that hears the pastor. The bar fills as it hears sound." },
    TEST_MIC,
    PROJECT,
    LINKS,
    { target: "design", title: "Make it look like your church", body: "Design changes the background, the font and the colours of the verses, on the screen and on the livestream." },
    { target: "start", title: "Start when the service starts", body: "ReedArk listens and suggests each verse as it's preached. The first verse named turns Live on; or turn it on yourself (L)." },
    { target: "search", title: "Or find a verse yourself", body: "Type a reference like John 3 16, or words from the verse. Press / from anywhere to come here." },
  ],
  songs: [
    { target: "mic", title: "Choose your sound", body: "Pick the sound desk's feed with the singers and the band. ReedArk follows the words as they're sung." },
    { target: "song-search", title: "Find a song", body: "Search your library by its title or a line of its words. Not there? Search online, under the results." },
    { target: "song-add", title: "Add your own", body: "Paste or type the lyrics, and ReedArk makes them into slides for the screen." },
    { target: "playlist", title: "Plan today's songs", body: "Make a playlist in the order you'll sing them, so the next song is ready when it starts." },
    TEST_MIC,
    PROJECT,
    LINKS,
    { target: "design", title: "Make it look like your church", body: "Design changes the background, the font and the colours of the lyrics, on the screen and on the livestream." },
    { target: "start", title: "Start worship", body: "ReedArk listens and points at the slide being sung. You choose what goes on the screen, with Live (L) on." },
  ],
  slides: [
    { target: "slides-tabs", title: "Presentations and announcements", body: "Presentations are your sermon slides and notices. Announcements scroll across the bottom of the screen during the service." },
    { target: "slides-write", title: "Write it, get slides", body: "Paste the announcements as you'd send them on WhatsApp. Each one becomes a slide." },
    { target: "slides-templates", title: "Start from a template", body: "Ready-made slides, like Prayer points. Use one and change any word, colour or picture." },
    { target: "slides-search", title: "Find a slide", body: "Search every presentation by its name or by the words on its slides." },
    { target: "slides-import", title: "Bring the slides you already use", body: "Import a PowerPoint, a Google Slides link or a PDF. Your Offering or Announcements slides are then offered to you when that part of the service starts." },
    { target: "slides-new", title: "Or make your own", body: "Start a new presentation and design its slides here: words, pictures, videos, countdowns, charts and QR codes." },
    { target: "slides-deck", title: "Present", body: "Open a presentation to present it. The arrows step through it, Enter puts it live and Esc clears the screen." },
  ],
};

/** Opens a guide again (the keyboard shortcuts list); its detail is the guide's id. */
export const TOUR_EVENT = "reedark:tour";
/** Skip was pressed: a guide left open in another console closes too. */
const SKIP_EVENT = "reedark:tour-skip";
const seenKey = (guide: GuideId, userId: string) => `reedark.tour.${guide}:${userId}`;
/** On the person's account (auth user_metadata.guide_<id>): a new version of a guide is a new value. */
const VERSION = "1";
/** Seen already: the account says so (the Scriptures guide's first record was guide_seen). */
const seenOnAccount = (guide: GuideId, meta: Record<string, unknown> | undefined) => meta?.[`guide_${guide}`] === VERSION || (guide === "scriptures" && meta?.guide_seen === "scriptures-1");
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
 * `ready`: the console is set up to start (the Bible loaded, no service running).
 * `active`: this console is the one on screen; on another, it waits.
 * `started`: the service has started (or the screen went live); the guide closes.
 */
export function ConsoleGuide({ guide, userId, ready, active, started }: { guide: GuideId; userId: string; ready: boolean; active: boolean; started: boolean }) {
  const steps = STEPS[guide];
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const [box, setBox] = useState<DOMRect | null>(null);

  // Until this person has finished it: this computer remembers, and so does their account.
  useEffect(() => {
    if (!ready || !active) return;
    try {
      const here = localStorage.getItem(seenKey(guide, userId));
      if (here === VERSION || (guide === "scriptures" && here === "scriptures-1")) return;
    } catch {}
    let live = true;
    void supabaseBrowser()
      .auth.getUser()
      .then(({ data, error }) => {
        if (!live || error || !data.user) return;
        if (seenOnAccount(guide, data.user.user_metadata as Record<string, unknown> | undefined)) {
          try {
            localStorage.setItem(seenKey(guide, userId), VERSION);
          } catch {}
        } else setOpen(true);
      });
    return () => {
      live = false;
    };
  }, [ready, active, guide, userId]);

  // And whenever it's asked for again.
  useEffect(() => {
    const again = (e: Event) => {
      if ((e as CustomEvent<GuideId>).detail !== guide) return;
      setAt(0);
      setOpen(true);
    };
    const skipped = () => setOpen(false);
    window.addEventListener(TOUR_EVENT, again);
    window.addEventListener(SKIP_EVENT, skipped);
    return () => {
      window.removeEventListener(TOUR_EVENT, again);
      window.removeEventListener(SKIP_EVENT, skipped);
    };
  }, [guide]);

  // The service started: the guide has done its job.
  if (open && started) setOpen(false);

  // Seen, here and on the account: this console's (Done), or every console's (Skip).
  const seen = (guides: GuideId[]) => {
    setOpen(false);
    try {
      for (const g of guides) localStorage.setItem(seenKey(g, userId), VERSION);
    } catch {}
    void supabaseBrowser().auth.updateUser({ data: Object.fromEntries(guides.map((g) => [`guide_${g}`, VERSION])) });
  };
  const finish = () => seen([guide]);
  const skip = () => {
    seen(Object.keys(STEPS) as GuideId[]);
    window.dispatchEvent(new Event(SKIP_EVENT));
  };

  // Follows the control as the page moves or resizes; skips a step whose control isn't there.
  useEffect(() => {
    if (!open || !active) return;
    const place = () => {
      let i = at;
      while (i < steps.length && !find(steps[i].target)) i++;
      // None of its controls on screen (a service already under way): put away for next time.
      if (i >= steps.length) return setOpen(false);
      if (i !== at) return setAt(i);
      const r = find(steps[i].target);
      setBox((b) => (b && r && b.x === r.x && b.y === r.y && b.width === r.width && b.height === r.height ? b : r));
    };
    place();
    const timer = setInterval(place, 250);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      clearInterval(timer);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, at, active, steps]);

  if (!open || !active || !box) return null;
  const step = steps[at];
  const shown = steps.filter((s, i) => i === at || find(s.target));
  const number = shown.indexOf(step) + 1;
  const last = !steps.slice(at + 1).some((s) => find(s.target));
  const back = (() => {
    for (let i = at - 1; i >= 0; i--) if (find(steps[i].target)) return i;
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
        className="pointer-events-none fixed z-[60] rounded-xl ring-1 ring-accent-fill transition-all duration-200"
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
        <p className="text-sm font-semibold">{step.title}</p>
        <p className="mt-1 text-sm leading-snug text-muted">{step.body}</p>
        <div className="mt-3 flex items-center gap-2">
          <span className="text-xs text-faint tabular-nums">
            {number} of {shown.length}
          </span>
          {!last && (
            <button type="button" onClick={skip} title="Skip the tips in every console" className="ml-auto h-8 rounded-md px-2 text-xs font-semibold text-muted transition hover:text-ink">
              Skip
            </button>
          )}
          {back >= 0 && (
            <button type="button" onClick={() => setAt(back)} className={`${last ? "ml-auto " : ""}h-8 rounded-md bg-surface-2 px-3 text-xs font-semibold hover:bg-surface-3`}>
              Back
            </button>
          )}
          <button type="button" onClick={() => (last ? finish() : setAt(at + 1))} className={`h-8 rounded-md bg-accent-fill px-3 text-xs font-semibold text-on-accent hover:brightness-105 ${back < 0 && last ? "ml-auto" : ""}`}>
            {last ? "Done" : "Next"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
