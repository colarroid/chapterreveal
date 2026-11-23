"use client";

import { useEffect, useRef } from "react";
import { onHeardLine } from "@/lib/live/heard";
import { ASK_WINDOW_MS, HeardWindow, NO_SLIDES_PAUSE_MS, SAID_WINDOW_MS, SAME_MOMENT_MS } from "@/lib/slides/cues";
import { supabaseBrowser } from "@/lib/supabase/client";
import { isListening } from "../scriptures/use-live-service";

// Learning which slide goes up when (lib/slides/cues.ts), out of the
// operator's sight: the Slides console hears what the listening console
// hears, and
//   - each time a slide goes up during a service, keeps what was said before
//     it (slide_moments);
//   - every few seconds while words come in, asks the AI which of the
//     church's slides is about to go up (api/slides/cue), which keeps its
//     guess to be graded against what the operator then does.
// Nothing is shown and nothing goes on the screen: that waits until the
// guesses are right 98% of the time (migration 0097, the admin site).

/** A slide, as far as this goes. */
interface CueSlide {
  id: string;
  deck_id: string | null;
}

export function useSlideLearning({ churchId, slides, onAir }: { churchId: string; slides: CueSlide[]; onAir: string | null }) {
  const latest = useRef({ slides, onAir });
  useEffect(() => {
    latest.current = { slides, onAir };
  });
  const heard = useRef(new HeardWindow());

  useEffect(() => {
    let asking = false;
    let lastAsked = 0;
    /** No slides to choose among yet (none put up in an earlier service): asked again after a while. */
    let quietUntil = 0;
    return onHeardLine(({ serviceId, text, at }) => {
      const w = heard.current;
      w.add(serviceId, text, at);
      const now = Date.now();
      if (asking || now < quietUntil || !w.due(now, lastAsked)) return;
      asking = true;
      lastAsked = now;
      w.asked();
      void fetch("/api/slides/cue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ heard: w.since(ASK_WINDOW_MS, now), serviceId, onAir: latest.current.onAir }),
      })
        .then((r) => (r.ok ? (r.json() as Promise<{ slides: number }>) : null))
        .then((answer) => {
          if (answer && answer.slides === 0) quietUntil = Date.now() + NO_SLIDES_PAUSE_MS;
        })
        .catch(() => {})
        .finally(() => {
          asking = false;
        });
    });
  }, []);

  // A slide going up during a service: what was said before it, kept. Slides
  // stepped through in one presentation are one moment (its first slide).
  const lastKept = useRef<{ deck: string | null; at: number } | null>(null);
  useEffect(() => {
    if (!onAir) return;
    const slide = latest.current.slides.find((s) => s.id === onAir);
    const w = heard.current;
    const serviceId = w.service;
    if (!slide || !serviceId || !isListening()) return;
    const now = Date.now();
    const last = lastKept.current;
    if (last && last.deck !== null && last.deck === slide.deck_id && now - last.at < SAME_MOMENT_MS) return;
    lastKept.current = { deck: slide.deck_id, at: now };
    void supabaseBrowser()
      .from("slide_moments")
      .insert({ church_id: churchId, service_id: serviceId, slide_id: slide.id, deck_id: slide.deck_id, said: w.since(SAID_WINDOW_MS, now).slice(-4000), how: "hand" })
      .then(() => {});
  }, [onAir, churchId]);
}
