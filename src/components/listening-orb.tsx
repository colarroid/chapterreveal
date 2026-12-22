"use client";

import { useEffect, useRef } from "react";
import { drawWhileSeen } from "@/lib/while-seen";

// While the console listens and nothing has been heard yet: a round field of
// dots, fuller and brighter towards the middle, rippling outwards. The ripple
// grows with the sound coming in (the same level the meter shows), so the
// operator can see at a glance that the preacher is being heard. In the
// theme's accent colour; still for people who ask for reduced motion.

/** Dots across the orb's width. */
const GRID = 15;

/** The level meter's mapping: speech sits around -30 to -12 dBFS, -60..0 dB become 0..1. */
const loudness = (rms: number) => (rms > 0 ? Math.max(0, Math.min(1, (20 * Math.log10(rms) + 60) / 60)) : 0);

export function ListeningOrb({ levelRef, size = 112, label = "Listening" }: { levelRef?: React.RefObject<{ rms: number; peak: number }>; size?: number; label?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    el.width = size * dpr;
    el.height = size * dpr;
    ctx.scale(dpr, dpr);
    const color = getComputedStyle(el).color;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const step = size / GRID;
    const middle = (GRID - 1) / 2;
    const maxDot = step * 0.42;
    let level = 0;
    const start = performance.now();

    const draw = (now: number) => {
      const t = (now - start) / 1000;
      // Eased towards the sound heard, so the orb breathes rather than flickers.
      const heard = loudness(levelRef?.current?.rms ?? 0);
      level += (heard - level) * 0.23;
      const swell = 0.18 + level * 0.9;

      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = color;
      for (let y = 0; y < GRID; y++) {
        for (let x = 0; x < GRID; x++) {
          const d = Math.hypot(x - middle, y - middle) / (middle + 0.5);
          if (d > 1) continue;
          const core = 1 - d;
          // A ripple running outwards from the middle.
          const wave = still ? 0 : Math.sin(t * 3.2 - d * 7);
          const r = maxDot * Math.max(0.12, 0.22 + core * 0.62 + wave * 0.16 * swell + level * core * 0.25);
          ctx.globalAlpha = Math.min(1, 0.18 + core * 0.7 + (wave + 1) * 0.08 * swell);
          ctx.beginPath();
          ctx.arc(x * step + step / 2, y * step + step / 2, Math.min(r, step * 0.48), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    };
    if (!still) return drawWhileSeen(el, draw);
    const raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [levelRef, size]);

  return (
    <span className="inline-flex flex-col items-center gap-3">
      <canvas ref={canvas} aria-hidden className="text-accent-fill" style={{ width: size, height: size }} />
      {label && <span className="text-sm font-medium">{label}</span>}
    </span>
  );
}
