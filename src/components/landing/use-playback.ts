"use client";

import { useEffect, useRef, useState } from "react";
import { useMediaQuery } from "@/lib/use-origin";

/** True when the viewer asked the OS for less motion. */
export function useReducedMotion(): boolean {
  return useMediaQuery("(prefers-reduced-motion: reduce)", false);
}

/**
 * A looping clock for a landing-page demo. Runs only while the element is on
 * screen and not paused. With reduced motion it parks on `stillAt`, the
 * moment that best shows the finished state.
 */
export function usePlayback(loopMs: number, stillAt: number, startAt = stillAt) {
  const ref = useRef<HTMLDivElement>(null);
  // Starts from `startAt` (the still moment unless given), so a demo can open at its beginning.
  const [running, setT] = useState(startAt);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(false);
  const reduced = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (reduced || paused || !visible) return;
    // About 20 updates a second is plenty for these demos and keeps the
    // landing page light on slow machines.
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dt = now - last;
      if (dt >= 50) {
        setT((prev) => (prev + dt) % loopMs);
        last = now;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [paused, visible, reduced, loopMs, stillAt]);

  return { ref, t: reduced ? stillAt : running, paused: paused || reduced, toggle: () => setPaused((p) => !p), canPlay: !reduced };
}
