"use client";

import { useEffect, useRef } from "react";
import { onHeardLine } from "@/lib/live/heard";
import { ASK_WINDOW_MS, closestCue, CUE_SCORE, CUE_TAIL, HeardWindow, NO_SLIDES_PAUSE_MS, SAID_WINDOW_MS, SAME_MOMENT_MS, type CueCandidate } from "@/lib/slides/cues";
import { embedTexts, startVerseMatch } from "@/lib/scripture/verse-match";
import { supabaseBrowser } from "@/lib/supabase/client";
import { isListening } from "../scriptures/use-live-service";

// Learning which slide goes up when (lib/slides/cues.ts), out of the
// operator's sight: the Slides console hears what the listening console
// hears, and
//   - each time a slide goes up during a service, keeps what was said before
//     it (slide_moments);
//   - every few seconds while words come in, compares what's being said now
//     with what was said before each of the church's slides went up in
//     earlier services, on this computer (closestCue), and keeps a close one
//     as a guess (slide_cue_guesses) to be graded against what the operator
//     then does.
// Nothing is shown and nothing goes on the screen: that waits until the
// guesses are right 98% of the time (migration 0097, the admin site).

/** A slide, as far as this goes. */
interface CueSlide {
  id: string;
  deck_id: string | null;
  title?: string | null;
}

/** Earlier moments to compare with: the last this many days. */
const LOOK_BACK_DAYS = 90;
/** Of a slide's earlier moments, the latest this many (and its cue, if set). */
const MOMENTS_EACH = 3;
/** A slide guessed again within this long of its last guess is the same guess. */
const GUESS_AGAIN_MS = 10 * 60_000;
/** What the guesses were made with, kept with each (slide_cue_guesses.model). */
const MODEL = "on-device bge-small-en-v1.5";

/** The church's slides put up in earlier services, with what was said before each, as numbers. */
async function loadCandidates(churchId: string, serviceId: string): Promise<CueCandidate[] | null> {
  const supabase = supabaseBrowser();
  const since = new Date(Date.now() - LOOK_BACK_DAYS * 86_400_000).toISOString();
  const [{ data: moments, error }, { data: cues }] = await Promise.all([
    supabase.from("slide_moments").select("slide_id, said").eq("church_id", churchId).neq("service_id", serviceId).gte("shown_at", since).order("shown_at", { ascending: false }).limit(400),
    supabase.from("slide_cues").select("slide_id, what").eq("church_id", churchId).eq("enabled", true),
  ]);
  if (error) return null;
  const texts = new Map<string, string[]>();
  for (const m of moments ?? []) {
    const said = ((m.said as string) ?? "").slice(-CUE_TAIL).trim();
    const list = texts.get(m.slide_id as string) ?? [];
    if (said && list.length < MOMENTS_EACH) list.push(said);
    texts.set(m.slide_id as string, list);
  }
  for (const c of cues ?? []) texts.set(c.slide_id as string, [...(texts.get(c.slide_id as string) ?? []), c.what as string]);
  const flat = [...texts.entries()].flatMap(([slideId, list]) => list.map((t) => ({ slideId, t })));
  if (!flat.length) return [];
  const vectors = await embedTexts(flat.map((f) => f.t));
  if (!vectors) return null;
  const bySlide = new Map<string, Float32Array[]>();
  flat.forEach((f, i) => bySlide.set(f.slideId, [...(bySlide.get(f.slideId) ?? []), vectors[i]]));
  return [...bySlide.entries()].map(([slideId, vs]) => ({ slideId, vectors: vs }));
}

export function useSlideLearning({ churchId, slides, onAir }: { churchId: string; slides: CueSlide[]; onAir: string | null }) {
  const latest = useRef({ slides, onAir });
  useEffect(() => {
    latest.current = { slides, onAir };
  });
  const heard = useRef(new HeardWindow());

  useEffect(() => {
    let comparing = false;
    let lastAsked = 0;
    /** The slides to choose among, for the service they were loaded for (none yet: tried again later). */
    let loaded: { serviceId: string; list: CueCandidate[]; at: number } | null = null;
    const guessedAt = new Map<string, number>();
    return onHeardLine(({ serviceId, text, at }) => {
      const w = heard.current;
      w.add(serviceId, text, at);
      const now = Date.now();
      if (comparing || !w.due(now, lastAsked)) return;
      // A church with no earlier moments yet: looked for again after a while.
      if (loaded?.serviceId === serviceId && !loaded.list.length && now - loaded.at < NO_SLIDES_PAUSE_MS) return;
      comparing = true;
      lastAsked = now;
      w.asked();
      // The model the console uses for verses; this tab may not be listening for them yet.
      startVerseMatch();
      void (async () => {
        if (loaded?.serviceId !== serviceId || (!loaded.list.length && now - loaded.at >= NO_SLIDES_PAUSE_MS)) {
          const list = await loadCandidates(churchId, serviceId);
          // Not ready (the model still loading, or the internet down): tried again next time.
          if (!list) return;
          loaded = { serviceId, list, at: Date.now() };
        }
        if (!loaded.list.length) return;
        const said = w.since(ASK_WINDOW_MS, now);
        const [vector] = (await embedTexts([said.slice(-CUE_TAIL)])) ?? [];
        if (!vector) return;
        const hit = closestCue(vector, loaded.list, latest.current.onAir);
        if (!hit || Date.now() - (guessedAt.get(hit.slideId) ?? 0) < GUESS_AGAIN_MS) return;
        guessedAt.set(hit.slideId, Date.now());
        const slide = latest.current.slides.find((s) => s.id === hit.slideId);
        await supabaseBrowser()
          .from("slide_cue_guesses")
          .insert({
            church_id: churchId,
            service_id: serviceId,
            slide_id: hit.slideId,
            heard: said.slice(-4000),
            sure: hit.score >= CUE_SCORE + 0.07,
            why: `as close as ${hit.score.toFixed(2)} to what was said before it went up before`,
            what: (slide?.title || "Untitled").slice(0, 300),
            model: MODEL,
          })
          .then(() => {});
      })().finally(() => {
        comparing = false;
      });
    });
  }, [churchId]);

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
