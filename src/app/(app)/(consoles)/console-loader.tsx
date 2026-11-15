"use client";

import { CircleCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DAY, SETTLE, Wash } from "@/components/landing/difference-cards";
import type { ConsolePath } from "./active";
import { STEPS, useStepsDone } from "./load-steps";

// While a console opens, the whole screen shows what it's getting ready, in
// the style of the home page's "The AI powered platform self-improves."
// card turned light: a pale green wash filling the screen, and on it, in
// dark, a status line that rolls over as each step finishes and a glass bar
// filling. Driven by what has really loaded (load-steps.ts). The console stays
// hidden underneath until everything's in, then the loader fades.
//
// Never for long: after 15 seconds it steps aside whatever is left, so it
// can't hold up a service. Ready at once (everything kept on this
// computer): it goes straight away, without stopping on "Ready".

/** Ready sooner than this: no "Ready" moment, just a quick fade. */
const QUICK_MS = 350;
/** Otherwise "Ready" stays this long before fading. */
const READY_MS = 700;
const FADE_MS = 400;
const GIVE_UP_MS = 15_000;

export function ConsoleLoader({ path }: { path: ConsolePath }) {
  const steps = STEPS[path];
  const done = useStepsDone(path);
  const count = steps.filter((s) => done.has(s.key)).length;
  const ready = count === steps.length;
  const [phase, setPhase] = useState<"loading" | "ready" | "fading" | "gone">(ready ? "gone" : "loading");
  const [slow, setSlow] = useState(false);
  const [p, setP] = useState(0);

  useEffect(() => {
    const quick = setTimeout(() => setSlow(true), QUICK_MS);
    const giveUp = setTimeout(() => setPhase((ph) => (ph === "gone" ? ph : "fading")), GIVE_UP_MS);
    return () => {
      clearTimeout(quick);
      clearTimeout(giveUp);
    };
  }, []);
  useEffect(() => {
    if (!ready) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- follows what has loaded
    setPhase((ph) => (ph !== "loading" ? ph : slow ? "ready" : "fading"));
  }, [ready, slow]);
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
    if (phase === "gone") return;
    const t = setInterval(() => setP((v) => v + (target.current - v) * (target.current === 100 ? 0.35 : 0.05)), 80);
    return () => clearInterval(t);
  }, [phase]);

  if (phase === "gone") return null;
  const finished = ready || phase !== "loading";
  const label = finished ? "Ready" : steps.find((s) => !done.has(s.key))!.label;
  const shown = Math.round(finished ? Math.max(p, 99.5) : p);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className="fixed inset-0 z-[90] grid place-items-center overflow-hidden"
      style={{ background: DAY[1], opacity: phase === "fading" ? 0 : 1, transition: `opacity ${FADE_MS}ms ease`, pointerEvents: phase === "fading" ? "none" : undefined }}
    >
      <Wash palette={DAY} scale={3} />
      <div className="relative w-[min(70vw,300px)]">
        {/* The status line: each new step rises in as the last one goes. */}
        <div className="relative h-3.5">
          <span key={label} className="absolute inset-x-0 top-0 flex items-center justify-center gap-1.5" style={{ animation: `line-in 600ms ${SETTLE} both` }}>
            <CircleCheck size={13} className={`shrink-0 text-black transition-[opacity,transform] duration-[600ms] ${label === "Ready" ? "scale-110 opacity-100" : "opacity-50"}`} />
            <span className="text-sheen-dark text-[14px] leading-none tracking-[-0.02em] whitespace-nowrap tabular-nums">
              {label === "Ready" ? "Ready" : `${label} · ${shown}%`}
            </span>
          </span>
        </div>
        {/* The glass bar, in dark. */}
        <div
          className="relative mt-4 h-[10px] overflow-hidden rounded-full"
          style={{ background: "linear-gradient(169.5deg, rgb(0 0 0 / 0.08) 35%, rgb(0 0 0 / 0.02) 107%)", boxShadow: "inset 0 0 0 0.5px rgb(0 0 0 / 0.55)" }}
        >
          <div
            className="bar-sweep absolute inset-y-0 left-0 overflow-hidden rounded-full"
            style={{ width: `${shown}%`, transition: "width 200ms linear", background: "linear-gradient(90deg, rgb(0 0 0 / 0.3), rgb(0 0 0 / 0.75) 60%, #0a0a0a)" }}
          />
        </div>
      </div>
    </div>
  );
}
