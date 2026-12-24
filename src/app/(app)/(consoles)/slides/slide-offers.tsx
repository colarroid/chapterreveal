"use client";

import { useEffect, useRef } from "react";
import { onHeardLine } from "@/lib/live/heard";
import { HeardWindow, SAID_WINDOW_MS, SAME_MOMENT_MS, type ShownHow } from "@/lib/slides/cues";
import { MomentWatch } from "@/lib/slides/moments";
import type { HeardMoment } from "@/lib/slides/moments";
import { currentOffers, dropAllOffers, dropOffer, makeOffer } from "@/lib/slides/slide-offers";
import { supabaseBrowser } from "@/lib/supabase/client";
import { isListening } from "../scriptures/use-live-service";
import { toSlide, type SavedSlide } from "./saved-slides";

// The right slide, ready: the Slides console hears what the listening
// console hears, and when a part of the service starts ("let's package our
// offering", lib/slides/moments.ts) it offers the church's own slides for it
// (lib/slides/parts.ts: found by name, or set in the slide's menu), as a
// card in whichever console is open (offer-card.tsx). The operator puts it
// up: it never goes up by itself. Each offer is kept (slide_cue_guesses) and
// each slide that goes up keeps what was said before it (slide_moments), so
// the admin site can say how often the offers are right.

/** An offer not taken up goes away after this long. */
const OFFER_MS = 4 * 60_000;
/** A slide that's just been up isn't offered again. */
const JUST_UP_MS = 10 * 60_000;
/** What the offers are made with, kept with each (slide_cue_guesses.model). */
const MODEL = "phrases v1";

export function useSlideOffering({ churchId, slides, parts, onAir, open }: { churchId: string; slides: SavedSlide[]; /** The slides ready for each part of a service. */ parts: ReadonlyMap<HeardMoment, SavedSlide[]>; onAir: string | null; /** Puts a slide up in this console, open on it. */ open: (s: SavedSlide) => void }) {
  const latest = useRef({ slides, parts, onAir, open });
  useEffect(() => {
    latest.current = { slides, parts, onAir, open };
  });
  const heard = useRef(new HeardWindow());
  /** When each slide was last up. */
  const wasUp = useRef(new Map<string, number>());

  /** A slide went up during a service: what was said before it, kept. */
  const keep = useRef((slide: { id: string; deck_id: string | null }, how: ShownHow) => {
    void [slide, how];
  });
  const lastKept = useRef<{ deck: string | null; at: number } | null>(null);
  useEffect(() => {
    keep.current = (slide, how) => {
      const w = heard.current;
      const serviceId = w.service;
      const now = Date.now();
      wasUp.current.set(slide.id, now);
      if (!serviceId || !isListening()) return;
      // Slides stepped through in one presentation are one moment (its first slide), unless they're each for a part of their own.
      const last = lastKept.current;
      const stepped = how === "hand" && ![...latest.current.parts.values()].some((l) => l[0]?.id === slide.id);
      if (stepped && last && last.deck !== null && last.deck === slide.deck_id && now - last.at < SAME_MOMENT_MS) return;
      lastKept.current = { deck: slide.deck_id, at: now };
      void supabaseBrowser()
        .from("slide_moments")
        .insert({ church_id: churchId, service_id: serviceId, slide_id: slide.id, deck_id: slide.deck_id, said: w.since(SAID_WINDOW_MS, now).slice(-4000), how })
        .then(() => {});
    };
  }, [churchId]);

  useEffect(() => {
    const watch = new MomentWatch();
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const stop = onHeardLine(({ serviceId, text, at }) => {
      heard.current.add(serviceId, text, at);
      const moment = watch.hear(serviceId, text, at);
      if (!moment) return;
      const mine = latest.current.parts.get(moment) ?? [];
      const now = Date.now();
      if (!mine.length || mine.some((s) => s.id === latest.current.onAir || now - (wasUp.current.get(s.id) ?? 0) < JUST_UP_MS)) return;
      const id = `${moment}-${now}`;
      const find = (slideId: string) => latest.current.slides.find((s) => s.id === slideId);
      makeOffer({
        id,
        moment,
        last: -1,
        slides: mine.map((s) => ({ id: s.id, title: s.title, slide: toSlide(s) })),
        shown: (slideId) => {
          const s = find(slideId);
          if (s) keep.current(s, "suggested");
        },
        openInSlides: (slideId) => {
          const s = find(slideId);
          if (s) latest.current.open(s);
        },
      });
      // One that was put up stays a while longer, to put back after a verse or for its next slide.
      const away = (after: number) => {
        const t = setTimeout(() => {
          timers.delete(t);
          const last = Math.max(0, ...mine.map((s) => wasUp.current.get(s.id) ?? 0));
          const left = last >= now ? last + JUST_UP_MS - Date.now() : 0;
          if (left > 0) away(left);
          else dropOffer(id);
        }, after);
        timers.add(t);
      };
      away(OFFER_MS);
      void supabaseBrowser()
        .from("slide_cue_guesses")
        .insert({ church_id: churchId, service_id: serviceId, slide_id: mine[0].id, heard: heard.current.since(25_000, now).slice(-4000), sure: true, why: `heard: ${moment}`, what: (mine[0].title || "Untitled").slice(0, 300), model: MODEL })
        .then(() => {});
    });
    return () => {
      stop();
      timers.forEach(clearTimeout);
      dropAllOffers();
    };
  }, [churchId]);

  // One went up by hand: kept, and its card has done its work.
  useEffect(() => {
    if (!onAir) return;
    const slide = latest.current.slides.find((s) => s.id === onAir);
    if (!slide) return;
    const offer = currentOffers().find((o) => o.slides.some((s) => s.id === onAir));
    keep.current(slide, offer ? "suggested" : "hand");
    if (offer) dropOffer(offer.id);
  }, [onAir]);
}
