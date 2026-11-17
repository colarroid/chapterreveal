"use client";

import { useEffect, useRef, useState } from "react";
import type { ConsolePath } from "./active";
import { STEPS, useStepsDone } from "./load-steps";

// While a console opens, the whole screen shows how far it has got: a plain
// light background and, in dark, "LOADING" scrambling into place (beui's
// "Scramble" loader) over a thin bar driven by what has really loaded
// (load-steps.ts). It settles on "READY", the console underneath stays
// hidden until everything's in, then the loader fades.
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
/** The loader's scale: the word is 0.42 of it, less 30%, then 40% smaller again. */
const SIZE = 72;
const WORD_PX = SIZE * 0.42 * 0.7 * 0.6;
/**
 * The bar is 2.5 times as wide as the word. "LOADING" in Geist Mono with
 * 0.2em spacing is 5.4em wide (7 letters of 0.6em, 6 gaps of 0.2em).
 */
const BAR_PX = Math.round(WORD_PX * 5.4 * 2.5);
/** What a letter shows while it's still scrambling. */
const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<>/*#@";
/** One pass of the word settling, letter by letter. */
const SCRAMBLE_MS = 1000;

/** `target` scrambling into place, left to right, over and over; still with reduced motion. */
function Scramble({ target }: { target: string }) {
  const [text, setText] = useState(target);
  useEffect(() => {
    // Reduced motion: the word as it is (keyed by it, so already showing).
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let tick = 0;
    const total = target.length + 4;
    const id = setInterval(() => {
      const reveal = tick % total;
      let next = "";
      for (let i = 0; i < target.length; i++) next += i < reveal ? target[i] : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
      setText(next);
      tick++;
    }, (SCRAMBLE_MS / target.length) * 0.55);
    return () => clearInterval(id);
  }, [target]);
  return (
    // The letter spacing also follows the last letter: taken back, so the word sits centred.
    <span aria-hidden className="mr-[-0.2em] font-mono font-medium tracking-[0.2em] tabular-nums" style={{ fontSize: WORD_PX, lineHeight: 1 }}>
      {text}
    </span>
  );
}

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
      <span className="flex flex-col items-center" style={{ gap: SIZE * 0.14, width: BAR_PX }}>
        <Scramble key={finished ? "ready" : "loading"} target={finished ? "READY" : "LOADING"} />
        <span className="w-full overflow-hidden rounded-full bg-current/15" style={{ height: Math.max(3, SIZE * 0.1) }}>
          <span className="block h-full rounded-full bg-current" style={{ width: `${shown}%`, transition: "width 120ms linear" }} />
        </span>
      </span>
      <span className="sr-only">{label}</span>
    </div>
  );
}
