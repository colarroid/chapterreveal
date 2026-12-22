"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { publishToConsoles } from "@/lib/live/screen";
import { asksForScreen, BRING_BACK_MS, isReading, isTalkedAbout, versePhrases, verseKeywords, waitingSince, type TakeDown } from "@/lib/live/take-down";
import type { Slide } from "@/lib/scripture/bible";
import { supabaseBrowser } from "@/lib/supabase/client";
import { ALL_POINTS } from "./console-parts";

// Sermon points kept off the main screen (the "Show on main screen" switch on
// the Sermon points panel, off): a point goes up on the points link alone,
// beside whatever the main screen has, and comes off by the same rules as a
// verse. With the switch on none of this is used: points go up as they always
// did, and the points link follows the main screen's (console.tsx).

interface Options {
  churchId: string;
  serviceId: string | null;
  /** The church's choice as the page loaded. */
  onMainAtFirst: boolean;
  takeDown: TakeDown;
}

const quietNow = () => ({ phrases: new Set<number>(), keywords: new Set<string>(), since: 0, readAt: 0, namedAt: 0, talkedAt: 0 });

export function usePointsLink({ churchId, serviceId, onMainAtFirst, takeDown }: Options) {
  const [onMain, setOnMainState] = useState(onMainAtFirst);
  const onMainRef = useRef(onMainAtFirst);
  /** The church's choice, from here or from another computer. */
  const take = useCallback((on: boolean) => {
    onMainRef.current = on;
    setOnMainState(on);
  }, []);
  /** The operator's own change: for the whole church, and every console open. */
  const choose = useCallback(
    (on: boolean) => {
      take(on);
      const supabase = supabaseBrowser();
      void supabase.from("screens").update({ points_on_main: on }).eq("church_id", churchId).then(() => {});
      void publishToConsoles(supabase, churchId, { type: "points-on-main", on });
    },
    [take, churchId],
  );
  // Read again as each service starts: a console left open for days may have missed a change.
  useEffect(() => {
    if (!serviceId) return;
    let live = true;
    void supabaseBrowser()
      .from("screens")
      .select("points_on_main")
      .eq("church_id", churchId)
      .maybeSingle()
      .then(({ data }) => {
        if (live && typeof data?.points_on_main === "boolean") take(data.points_on_main);
      });
    return () => {
      live = false;
    };
  }, [serviceId, churchId, take]);

  /** The point up on the points link alone, by its label (ALL_POINTS: the list). */
  const [up, setUp] = useState<string | null>(null);
  const upRef = useRef<string | null>(null);
  const [kept, setKept] = useState(false);
  const words = useRef(quietNow());
  const cameOff = useRef<{ label: string; at: number } | null>(null);
  const show = useCallback((label: string, slide: Slide, keep = false) => {
    upRef.current = label;
    setUp(label);
    setKept(keep);
    cameOff.current = null;
    words.current = { ...quietNow(), phrases: versePhrases(slide.lines), keywords: verseKeywords(slide.lines), since: Date.now() };
  }, []);
  const off = useCallback(() => {
    upRef.current = null;
    setUp(null);
  }, []);

  /** Each line heard: is the point still being talked about? */
  const heard = useCallback((text: string) => {
    const w = words.current;
    if (!upRef.current) return;
    if (isReading(w.phrases, text)) w.readAt = Date.now();
    else if (isTalkedAbout(w.keywords, text)) w.talkedAt = Date.now();
  }, []);
  // Taken down on its own as a verse is, by the church's choice in Settings. The list of all points stays.
  const armed = takeDown.mode !== "manual" && !!up && up !== ALL_POINTS && !kept;
  useEffect(() => {
    if (!armed) return;
    const t = setInterval(() => {
      const now = Date.now();
      if (now - waitingSince(words.current, takeDown.mode) < takeDown.seconds * 1000) return;
      if (upRef.current) cameOff.current = { label: upRef.current, at: now };
      off();
    }, 500);
    return () => clearInterval(t);
  }, [armed, takeDown, off]);
  /** "Put that point back up": the one that came off this link by itself, or null. "Put that back up" too, unless something came off the main screen since. */
  const askedBack = useCallback((text: string, mainOffAt: number): string | null => {
    const c = cameOff.current;
    if (!c || upRef.current || Date.now() - c.at > BRING_BACK_MS) return null;
    const asked = asksForScreen(text);
    return asked === "point" || (asked === "any" && c.at >= mainOffAt) ? c.label : null;
  }, []);

  return { onMain, onMainRef, take, choose, up, upRef, show, off, heard, askedBack };
}
