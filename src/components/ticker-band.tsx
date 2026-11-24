"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { BAND, oneLine, paceRate, type TickerLook } from "@/lib/live/ticker";

// An announcement crossing its band (lib/live/ticker.ts): the words enter on
// the right and leave on the left, then come round again, at the same pace
// on any size of screen. Drawn by the output page over whatever else is up,
// and by the console as a preview. Its parent must have a size: the band is
// a share of its height, at its top or bottom.

export function TickerBand({ text, look, at = "position" }: { text: string; look: TickerLook; at?: "position" | "bottom" }) {
  const box = useRef<HTMLDivElement>(null);
  const words = useRef<HTMLSpanElement>(null);
  // One crossing: from just off the right edge until the last word has left on the left.
  const [seconds, setSeconds] = useState(20);
  const line = oneLine(text);
  useLayoutEffect(() => {
    const b = box.current;
    const w = words.current;
    if (!b || !w) return;
    const measure = () => {
      const width = b.clientWidth;
      if (!width) return;
      setSeconds(Math.max(4, (width + w.scrollWidth) / (width * paceRate(look.pace))));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(b);
    ro.observe(w);
    return () => ro.disconnect();
  }, [line, look.pace, look.size]);
  const bottom = at === "bottom" || look.position === "bottom";
  return (
    <div
      ref={box}
      aria-label={line}
      className={`pointer-events-none absolute inset-x-0 z-20 overflow-hidden [container-type:size] ${bottom ? "bottom-0" : "top-0"}`}
      style={{ height: `${BAND[look.size] * 100}%`, background: look.background }}
    >
      {look.image && (
        // eslint-disable-next-line @next/next/no-img-element -- the church's own upload
        <img src={look.image} alt="" className="absolute inset-0 h-full w-full object-cover" />
      )}
      <span
        ref={words}
        key={`${line}|${seconds}`}
        className="ticker-words absolute top-0 left-full flex h-full items-center font-bold whitespace-nowrap motion-reduce:animate-none"
        style={{ color: look.color, fontSize: "52cqh", fontFamily: "var(--font-inter-face), system-ui, sans-serif", animationDuration: `${seconds}s`, textShadow: look.image ? "0 0.05em 0.2em rgba(0,0,0,0.55)" : undefined }}
      >
        {line}
      </span>
    </div>
  );
}
