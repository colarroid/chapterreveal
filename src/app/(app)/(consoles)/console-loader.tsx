"use client";

import { useEffect, useRef, useState } from "react";
import type { ConsolePath } from "./active";
import { STEPS, useStepsDone } from "./load-steps";

// While a console opens, the whole screen shows how far it has got: a plain
// light background and, in dark, a percentage over a thin bar (beui's
// "Percent" loader), driven by what has really loaded (load-steps.ts). The
// console stays hidden underneath until everything's in, then the loader
// fades.
//
// Never for long: after 15 seconds it steps aside whatever is left, so it
// can't hold up a service. Ready at once (everything kept on this
// computer): it goes straight away.

/** Ready sooner than this: no 100% moment, just a quick fade. */
const QUICK_MS = 350;
/** Otherwise 100% stays this long before fading. */
const READY_MS = 500;
const FADE_MS = 400;
const GIVE_UP_MS = 15_000;
/** The loader's scale: the number is 0.42 of it, the bar 1.4 wide. */
const SIZE = 72;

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

  // Towards the share of steps done, creeping on within the current step so
  // it never looks stuck, and to 100 when everything's in.
  const goal = ready ? 100 : Math.min(95, ((count + 0.85) / steps.length) * 100);
  const target = useRef(goal);
  useEffect(() => {
    target.current = goal;
  }, [goal]);
  useEffect(() => {
    if (phase === "gone") return;
    const t = setInterval(() => setP((v) => v + (target.current - v) * (target.current === 100 ? 0.35 : 0.05)), 40);
    return () => clearInterval(t);
  }, [phase]);

  if (phase === "gone") return null;
  const finished = ready || phase !== "loading";
  // Rounded up once it's finishing, so it lands on 100.
  const shown = Math.min(100, finished ? Math.ceil(p) : Math.round(p));
  const label = finished ? "Ready" : steps.find((s) => !done.has(s.key))!.label;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className="fixed inset-0 z-[90] grid place-items-center bg-[#fafafa] text-[#0a0a0a]"
      style={{ opacity: phase === "fading" ? 0 : 1, transition: `opacity ${FADE_MS}ms ease`, pointerEvents: phase === "fading" ? "none" : undefined }}
    >
      <span className="flex flex-col items-center" style={{ gap: SIZE * 0.14, width: SIZE * 1.4 }}>
        <span className="font-mono font-medium tabular-nums" style={{ fontSize: SIZE * 0.42, lineHeight: 1 }}>
          {shown}%
        </span>
        <span className="w-full overflow-hidden rounded-full bg-current/15" style={{ height: Math.max(3, SIZE * 0.1) }}>
          <span className="block h-full rounded-full bg-current" style={{ width: `${shown}%`, transition: "width 120ms linear" }} />
        </span>
      </span>
      <span className="sr-only">{label}</span>
    </div>
  );
}
