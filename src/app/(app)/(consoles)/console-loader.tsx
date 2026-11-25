"use client";

import { CircleCheck } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { offlineKit, type KitPart } from "@/lib/offline-kit";
import type { ConsolePath } from "./active";
import { ALL_STEPS, useStepsDone } from "./load-steps";

// While the consoles open, the whole screen shows how far they've got: a
// plain light background and, in dark, "LOADING" scrambling into place
// (beui's "Scramble" loader) over a thin bar, and under it what's being got
// now, one line at a time, the old line rising away as the next comes in (as
// the home page's "self-improves" card): every console's own data (load-steps.ts) and
// what a service needs with the internet gone (lib/offline-kit.ts: the
// Bibles, the verse finder, the offline listening model). It settles on
// "READY" once everything is in, then fades: nothing of a console shows
// before.
//
// The first time on a computer that's a download of about 140 MB. After
// that it's all kept here and the screen goes in a moment. On a slow line
// the operator can open the console without waiting (CONTINUE_AFTER_MS);
// the downloads carry on behind it. A part that can't download (offline the
// first time) is marked and doesn't hold the console up.

/** Ready sooner than this: no 100% moment, just a quick fade. */
const QUICK_MS = 350;
/** Otherwise 100% stays this long before fading. */
const READY_MS = 500;
const FADE_MS = 400;
/** A line rising away as the next comes in (line-in / line-out, globals.css). */
const LINE_MS = 600;
const SETTLE = "cubic-bezier(.16,.84,.24,1)";
/** From here the operator may open the console before everything's in. */
const CONTINUE_AFTER_MS = 20_000;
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

interface Row {
  key: string;
  label: string;
  state: KitPart["state"];
  /** "4 of 12", "23 of 65 MB". */
  detail?: string;
  /** 0 to 1 of this row. */
  share: number;
}

const mb = (n: number) => (n / 1e6).toFixed(n < 10e6 ? 1 : 0);

function kitRow(k: KitPart): Row {
  const share = k.state === "done" || k.state === "failed" ? 1 : k.total ? k.done / k.total : 0;
  let detail: string | undefined;
  if (k.state === "failed") detail = "Will try again later";
  else if (k.state === "loading" && k.total) detail = k.unit === "bytes" ? `${mb(k.done)} of ${mb(k.total)} MB` : `${k.done} of ${k.total}`;
  return { key: k.key, label: k.label, state: k.state, detail, share };
}

/** Everything the screen waits for, in order: each console's data, with the downloads after the Bible. */
function useRows(): Row[] {
  const done: Record<ConsolePath, ReadonlySet<string>> = { "/scriptures": useStepsDone("/scriptures"), "/songs": useStepsDone("/songs"), "/slides": useStepsDone("/slides") };
  const kit = useSyncExternalStore(offlineKit.subscribe, offlineKit.get, offlineKit.get);
  const steps: Row[] = ALL_STEPS.map((s) => {
    const ok = done[s.path].has(s.key);
    return { key: `${s.path}:${s.key}`, label: s.label, state: ok ? "done" : "waiting", share: ok ? 1 : 0 };
  });
  const rows = [...steps.slice(0, 2), kitRow(kit[0]), ...steps.slice(2), ...kit.slice(1).map(kitRow)];
  // The first not finished is the one being worked on.
  const current = rows.findIndex((r) => r.state === "waiting" || r.state === "loading");
  return rows.map((r, i) => (i === current && r.state === "waiting" ? { ...r, state: "loading" } : r));
}

export function ConsoleLoader() {
  const rows = useRows();
  const ready = rows.every((r) => r.state === "done" || r.state === "failed");
  const [phase, setPhase] = useState<"loading" | "ready" | "fading" | "gone">(ready ? "gone" : "loading");
  const [slow, setSlow] = useState(false);
  const [canContinue, setCanContinue] = useState(false);
  const [p, setP] = useState(0);

  useEffect(() => {
    const quick = setTimeout(() => setSlow(true), QUICK_MS);
    const offer = setTimeout(() => setCanContinue(true), CONTINUE_AFTER_MS);
    return () => {
      clearTimeout(quick);
      clearTimeout(offer);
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

  // Towards the share done (the downloads by their bytes), creeping on
  // within the current part so it never looks stuck, and to 100 when
  // everything's in. The two models are most of the waiting: they count for more.
  const weight = (r: Row) => (r.key === "listening" ? 4 : r.key === "verses" ? 3 : 1);
  const sum = rows.reduce((n, r) => n + weight(r), 0);
  const got = rows.reduce((n, r) => n + weight(r) * (r.state === "loading" && !r.share ? 0.3 : r.share), 0);
  const goal = ready ? 100 : Math.min(97, (got / sum) * 100);
  const target = useRef(goal);
  useEffect(() => {
    target.current = goal;
  }, [goal]);
  useEffect(() => {
    if (phase === "gone") return;
    const t = setInterval(() => setP((v) => v + (target.current - v) * (target.current === 100 ? 0.35 : 0.05)), 40);
    return () => clearInterval(t);
  }, [phase]);

  const finished = ready || phase !== "loading";
  const now = rows.find((r) => r.state === "loading");
  const label = finished ? "Ready" : (now?.label ?? "Loading");
  // The line under the bar: a new part brings a new line, and the one
  // before rises away for a moment (its numbers changing don't).
  const [line, setLine] = useState(label);
  const [previous, setPrevious] = useState<string | null>(null);
  const [lines, setLines] = useState(0);
  if (label !== line) {
    setPrevious(line);
    setLine(label);
    setLines((n) => n + 1);
  }
  useEffect(() => {
    if (!previous) return;
    const t = setTimeout(() => setPrevious(null), LINE_MS);
    return () => clearTimeout(t);
  }, [previous]);

  if (phase === "gone") return null;
  // Rounded up once it's finishing, so it lands on 100.
  const shown = Math.min(100, finished ? Math.ceil(p) : Math.round(p));
  const detail = !finished && now?.detail;
  const row = (text: string, key: string, motion: CSSProperties) => (
    <span key={key} className="absolute inset-x-0 top-0 flex items-center justify-center gap-1.5" style={motion}>
      <CircleCheck size={11} className={`shrink-0 transition-[opacity,transform] duration-[600ms] ${finished ? "scale-110 opacity-100" : "opacity-60"}`} />
      <span className="text-sheen-dark text-[12px] leading-none tracking-[-0.02em] whitespace-nowrap tabular-nums">{text}</span>
    </span>
  );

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
        {/* What's being got now, under the bar, centred. */}
        <span className="relative mt-1 block h-3 w-[min(24rem,calc(100vw-2rem))] text-[#0a0a0a]">
          {previous && row(previous, `out-${lines}`, { animation: `line-out 450ms ease both` })}
          {row(detail ? `${line} · ${detail}` : line, `in-${lines}`, previous ? { animation: `line-in ${LINE_MS}ms ${SETTLE} both` } : {})}
        </span>
        {canContinue && !finished && (
          <button
            type="button"
            onClick={() => setPhase("fading")}
            className="mt-2 rounded-full border border-[#0a0a0a]/15 px-3.5 py-1.5 text-[12px] font-medium text-[#0a0a0a]/70 transition-colors hover:border-[#0a0a0a]/40 hover:text-[#0a0a0a]"
          >
            Open the console now (downloads carry on)
          </button>
        )}
      </span>
      <span className="sr-only">{label}</span>
    </div>
  );
}
