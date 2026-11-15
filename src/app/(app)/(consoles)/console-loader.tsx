"use client";

import { CircleCheck } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { CardPanel, NIGHT, SETTLE } from "@/components/landing/difference-cards";
import type { ConsolePath } from "./active";
import { STEPS, useStepsDone } from "./loading";

// While a console opens, what it's getting ready, in the style of the home
// page's "The AI powered platform self-improves." card: a status line that
// rolls over as each step finishes and a glass bar filling, on the dark
// wash. Driven by what has really loaded (loading.ts).
//
// Only when it's worth seeing: not at all if the console is ready within a
// moment (everything kept on this computer), and never for long: after 15
// seconds it steps aside whatever is left, so it can't hold up a service.

/** Ready sooner than this: no loader at all. */
const SHOW_AFTER_MS = 350;
/** Once shown, "Ready" stays this long before fading. */
const READY_MS = 700;
const FADE_MS = 350;
const GIVE_UP_MS = 15_000;

export function ConsoleLoader({ path }: { path: ConsolePath }) {
  const steps = STEPS[path];
  const done = useStepsDone(path);
  const count = steps.filter((s) => done.has(s.key)).length;
  const ready = count === steps.length;
  const [phase, setPhase] = useState<"waiting" | "showing" | "ready" | "fading" | "gone">(ready ? "gone" : "waiting");
  const [p, setP] = useState(0);

  // Appear only if loading takes a moment; step aside after a while regardless.
  useEffect(() => {
    if (phase !== "waiting") return;
    const t = setTimeout(() => setPhase("showing"), SHOW_AFTER_MS);
    return () => clearTimeout(t);
  }, [phase]);
  useEffect(() => {
    const t = setTimeout(() => setPhase((ph) => (ph === "gone" ? ph : "fading")), GIVE_UP_MS);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!ready) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- follows what has loaded
    setPhase((ph) => (ph === "waiting" ? "gone" : ph === "showing" ? "ready" : ph));
  }, [ready]);
  useEffect(() => {
    if (phase === "ready") {
      const t = setTimeout(() => setPhase("fading"), READY_MS);
      return () => clearTimeout(t);
    }
    if (phase === "fading") {
      const t = setTimeout(() => setPhase("gone"), FADE_MS);
      return () => clearTimeout(t);
    }
  }, [phase]);

  // The bar: towards the share of steps done, creeping on within the current
  // step so it never looks stuck, and to the end when everything's in.
  const goal = ready ? 100 : Math.min(95, ((count + 0.85) / steps.length) * 100);
  const target = useRef(goal);
  useEffect(() => {
    target.current = goal;
  }, [goal]);
  useEffect(() => {
    if (phase === "gone" || phase === "waiting") return;
    const t = setInterval(() => setP((v) => v + (target.current - v) * (target.current === 100 ? 0.35 : 0.05)), 80);
    return () => clearInterval(t);
  }, [phase]);

  if (phase === "gone" || phase === "waiting") return null;
  const label = ready || phase !== "showing" ? "Ready" : steps.find((s) => !done.has(s.key))!.label;
  const shown = Math.round(phase === "showing" ? p : Math.max(p, 99.5));

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className="fixed inset-x-0 top-16 bottom-0 z-40 grid place-items-center bg-[#f7f7f6] px-4"
      style={{ opacity: phase === "fading" ? 0 : 1, transition: `opacity ${FADE_MS}ms ease` }}
    >
      <div className="w-full max-w-[420px] overflow-hidden rounded-[10px] shadow-pop">
        <CardPanel palette={NIGHT}>
          <div className="mx-auto w-[62%]">
            {/* The status line: each new step rises in as the last one rises away. */}
            <div className="relative h-3">
              <span key={label} className="absolute inset-x-0 top-0 flex items-center justify-center gap-1.5" style={{ animation: `line-in 600ms ${SETTLE} both` }}>
                <CircleCheck size={11} className={`shrink-0 text-white transition-[opacity,transform] duration-[600ms] ${label === "Ready" ? "scale-110 opacity-100" : "opacity-60"}`} />
                <span className="text-sheen text-[12px] leading-none tracking-[-0.02em] whitespace-nowrap tabular-nums">
                  {label === "Ready" ? "Ready" : `${label}  ${shown}%`}
                </span>
              </span>
            </div>
            {/* The glass bar. */}
            <div
              className="relative mt-[14px] h-[10px] overflow-hidden rounded-full"
              style={{ background: "linear-gradient(169.5deg, rgb(255 255 255 / 0.2) 35%, rgb(255 255 255 / 0) 107%)", boxShadow: "inset 0 0 0 0.5px rgb(255 255 255 / 0.9)" }}
            >
              <div
                className="bar-sweep absolute inset-y-0 left-0 overflow-hidden rounded-full"
                style={{ width: `${shown}%`, transition: "width 200ms linear", background: "linear-gradient(90deg, rgb(255 255 255 / 0.25), rgb(255 255 255 / 0.8) 60%, #fff)" } as CSSProperties}
              />
            </div>
          </div>
        </CardPanel>
      </div>
    </div>
  );
}
