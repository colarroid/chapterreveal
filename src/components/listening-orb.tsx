"use client";

import { useEffect, useRef } from "react";
import { drawWhileSeen } from "@/lib/while-seen";
import { SpikeOrb } from "./spike-orb";

// While the console listens and nothing has been heard yet: ReedArk's orb,
// rippling further and swelling with the sound coming in (the same level the
// meter shows), so the operator can see at a glance that the preacher is
// being heard. Still for people who ask for reduced motion.

/** The level meter's mapping: speech sits around -30 to -12 dBFS, -60..0 dB become 0..1. */
const loudness = (rms: number) => (rms > 0 ? Math.max(0, Math.min(1, (20 * Math.log10(rms) + 60) / 60)) : 0);
/** A quiet room barely stirs it; speech stirs it fully. */
const stirred = (rms: number) => Math.max(0, Math.min(1, (loudness(rms) - 0.25) / 0.45));

export function ListeningOrb({ levelRef, size = 112, label = "Listening" }: { levelRef?: React.RefObject<{ rms: number; peak: number }>; size?: number; label?: string }) {
  const ball = useRef<HTMLSpanElement>(null);
  const level = useRef(0);

  useEffect(() => {
    const el = ball.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    return drawWhileSeen(el, () => {
      // Eased towards the sound heard, so the orb breathes rather than flickers.
      level.current += (stirred(levelRef?.current?.rms ?? 0) - level.current) * 0.23;
      el.style.transform = `scale(${(1 + level.current * 0.12).toFixed(3)})`;
    });
  }, [levelRef]);

  return (
    <span className="inline-flex flex-col items-center gap-3">
      <span ref={ball} className="block" style={{ width: size, height: size }}>
        <SpikeOrb play level={level} className="size-full" />
      </span>
      {label && <span className="text-sm font-medium">{label}</span>}
    </span>
  );
}
