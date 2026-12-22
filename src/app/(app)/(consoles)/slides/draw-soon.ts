"use client";

import { useEffect, useRef, useState } from "react";

// A slide's thumbnail drawn when it comes into view, or before that, one at
// a time, when the computer has nothing else to do. An imported PowerPoint's
// slide is a lot of drawing (each checked before it's shown,
// lib/slides/clean-html.ts), and a presentation opened drew all of its at
// once, the ones far down the list too: 29 slides, 2 MB of drawing, froze the
// console for over 3 seconds (measured 2026-12-22), Live and the arrows with it.

const waiting = new Set<() => void>();
/** Those in view: their turn comes first. */
const seen = new Set<() => void>();
let turn: ReturnType<typeof setTimeout> | undefined;
let idle: number | undefined;

function run() {
  turn = idle = undefined;
  const [draw] = seen.size ? seen : waiting;
  draw?.();
  next();
}

/** One a turn, so a click or a key is never behind more than one. */
function next() {
  if (turn !== undefined) return;
  if (seen.size) {
    // In view: as soon as the last one is on screen, whatever else is going on.
    if (idle !== undefined) cancelIdleCallback(idle);
    idle = undefined;
    turn = setTimeout(run, 16);
  } else if (waiting.size && idle === undefined) {
    // Not in view: when there's nothing else to do.
    if (typeof requestIdleCallback === "function") idle = requestIdleCallback(run);
    else turn = setTimeout(run, 200);
  }
}

/** Whether to draw what `ref` holds the place of yet. Once drawn, it stays. */
export function useDrawSoon<T extends Element>(heavy: boolean) {
  const ref = useRef<T>(null);
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    if (!heavy || drawn) return;
    const forget = () => {
      waiting.delete(draw);
      seen.delete(draw);
    };
    const draw = () => {
      forget();
      setDrawn(true);
    };
    waiting.add(draw);
    next();
    const el = ref.current;
    if (!el) return forget;
    // `scrollMargin`: a little before it's scrolled to (where the browser knows it; elsewhere, as it shows).
    const watch = new IntersectionObserver(
      (es) => {
        if (es[es.length - 1].isIntersecting) seen.add(draw);
        else seen.delete(draw);
        next();
      },
      { rootMargin: "100px", scrollMargin: "100px" } as IntersectionObserverInit,
    );
    watch.observe(el);
    return () => {
      watch.disconnect();
      forget();
    };
  }, [heavy, drawn]);
  return { ref, draw: drawn || !heavy };
}
