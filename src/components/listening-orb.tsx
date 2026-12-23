"use client";

import { useEffect, useRef } from "react";
import { soundGauge } from "@/lib/live/sound-gauge";
import { drawWhileSeen } from "@/lib/while-seen";
import { SpikeOrb } from "./spike-orb";

// While the console listens and nothing has been heard yet: ReedArk's orb. It
// ripples, turns and swells with the sound coming in, and is still without
// any, so the operator can see at a glance whether the preacher is being
// heard. Always still for people who ask for reduced motion. With no
// microphone to go by (the features page's demo), it moves by itself.

export function ListeningOrb({ levelRef, size = 112, label = "Listening" }: { levelRef?: React.RefObject<{ rms: number; peak: number }>; size?: number; label?: string }) {
  const ball = useRef<HTMLSpanElement>(null);
  const level = useRef(0);

  useEffect(() => {
    const el = ball.current;
    if (!el || !levelRef || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const gauge = soundGauge();
    return drawWhileSeen(el, (now) => {
      const heard = gauge(levelRef.current, now);
      // Quick to start, slower to settle, so it breathes with the words rather than flickers.
      const next = level.current + (heard - level.current) * (heard > level.current ? 0.35 : 0.1);
      const at = heard === 0 && next < 0.02 ? 0 : next;
      if (at === level.current) return;
      level.current = at;
      el.style.transform = `scale(${(1 + at * 0.14).toFixed(3)})`;
      // For the moving picture, where the orb can't be drawn (spike-orb.tsx).
      el.style.setProperty("--orb-moving", at > 0.05 ? "1" : "0");
    });
  }, [levelRef]);

  return (
    <span className="inline-flex flex-col items-center gap-3">
      <span ref={ball} className="block" style={{ width: size, height: size }}>
        <SpikeOrb play level={levelRef ? level : undefined} className="size-full" />
      </span>
      {label && <span className="text-sm font-medium">{label}</span>}
    </span>
  );
}
