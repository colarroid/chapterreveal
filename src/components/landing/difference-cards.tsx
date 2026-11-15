"use client";

import { ChevronDown, CircleCheck, LoaderCircle, Play, Zap } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { APP_NAME } from "@/lib/brand";
import { BROWSERS } from "./browser-icons";
import { usePlayback } from "./use-playback";

// The media of "The difference" cards, after parloa.com's: a piece of the
// product playing one moment on a loop, on a soft moving background. The
// background follows Parloa's second card (six shades blended into a
// slow-moving wash, under a fine grain), in ReedArk's green instead of their
// blue-grey. Theirs is drawn with WebGL; ours is blurred CSS shapes
// drifting, nothing to download.

/** Soft settle, as on parloa.com's cards. */
export const SETTLE = "cubic-bezier(.16,.84,.24,1)";

/** ReedArk greens, darkest to lightest (the brand green last); dark enough throughout for white on top. */
const DUSK = ["#06371d", "#0b4d29", "#0e6634", "#11803f", "#16a34a", "#1ed760"];
/** Mostly white, with a little of the green coming through (the console's loader). */
export const DAY = ["#ffffff", "#fbfdfb", "#f2f8f4", "#e4f2e8", "#cdebd6", "#a7e0b8"];
/** Mostly black, with a little of the green coming through (the middle card). */
export const NIGHT = ["#000000", "#030604", "#07120b", "#0a1f12", "#0c3a20", "#11803f"];

// A fine grain over the panel (an SVG noise, drawn by the browser).
const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

/**
 * The wash's patches: where each sits, which shade of the palette it is, how
 * soft, and the path it drifts along (two waypoints, as a share of its own
 * size, and how long a round trip takes). Different lengths, so the pattern
 * never repeats in step.
 */
const WASH = [
  { at: { top: "0%", left: "-5%", height: "60%", width: "60%" }, shade: 0, blur: 48, path: { "--x1": "28%", "--y1": "18%", "--s1": 1.15, "--x2": "8%", "--y2": "34%", "--s2": 0.9, "--wash-time": "17s", "--wash-delay": "-3s" } },
  { at: { top: "10%", left: "45%", height: "55%", width: "60%" }, shade: 4, blur: 56, path: { "--x1": "-30%", "--y1": "20%", "--s1": 0.9, "--x2": "-12%", "--y2": "-14%", "--s2": 1.2, "--wash-time": "21s", "--wash-delay": "-8s" } },
  { at: { top: "50%", left: "50%", height: "55%", width: "55%" }, shade: 5, blur: 52, path: { "--x1": "-24%", "--y1": "-30%", "--s1": 1.2, "--x2": "-40%", "--y2": "-6%", "--s2": 0.95, "--wash-time": "15s", "--wash-delay": "-5s" } },
  { at: { top: "55%", left: "0%", height: "50%", width: "55%" }, shade: 1, blur: 50, path: { "--x1": "34%", "--y1": "-22%", "--s1": 1.1, "--x2": "18%", "--y2": "-40%", "--s2": 0.9, "--wash-time": "19s", "--wash-delay": "-11s" } },
  { at: { top: "30%", left: "20%", height: "40%", width: "45%" }, shade: 3, blur: 44, path: { "--x1": "22%", "--y1": "26%", "--s1": 1.25, "--x2": "-18%", "--y2": "10%", "--s2": 1, "--wash-time": "13s", "--wash-delay": "-2s" } },
];

/**
 * The moving wash and its grain, filling the positioned box it's put in.
 * `scale`: how much softer the patches are, for a wash much larger than a
 * card (the console's loader fills the screen).
 */
export function Wash({ palette = DUSK, scale = 1 }: { palette?: string[]; scale?: number }) {
  return (
    <>
      {/* Soft patches of the palette, each drifting on its own slow path
          (globals.css, .wash-blob), so the colours swirl past each other as
          on Parloa's cards rather than sliding as one. */}
      <div aria-hidden className="pointer-events-none absolute -inset-[20%]">
        {WASH.map((b, i) => (
          <div
            key={i}
            className="wash-blob absolute rounded-full"
            style={{ ...b.at, background: palette[b.shade], filter: `blur(${b.blur * scale}px)`, ...(b.path as CSSProperties) }}
          />
        ))}
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.09] mix-blend-soft-light" style={{ backgroundImage: GRAIN, backgroundSize: "160px 160px" }} />
    </>
  );
}

export function CardPanel({ children, palette = DUSK }: { children: ReactNode; palette?: string[] }) {
  return (
    <div className="relative grid aspect-[381/331] max-h-[420px] w-full place-items-center overflow-hidden" style={{ background: palette[2] }}>
      <Wash palette={palette} />
      <div className="relative w-full">{children}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 1. No experience needed: Start service, then translations switching by themselves.

const PRESS_AT = 900;
const STARTING_AT = 1150;
const SWAP_AT = 2700;
const STEP_MS = 1600;
const VERSIONS = [
  { short: "KJV", name: "King James Version" },
  { short: "BSB", name: "Berean Standard Bible" },
  { short: "ASV", name: "American Standard Version" },
  { short: "NHEB", name: "New Heart English Bible" },
];
const OUT_AT = SWAP_AT + 500 + VERSIONS.length * STEP_MS;
const START_LOOP = OUT_AT + 600;

export function StartServiceCard() {
  // With reduced motion it rests on a switched translation.
  const { ref, t } = usePlayback(START_LOOP, SWAP_AT + 500 + STEP_MS + 400, 0);
  const started = t >= SWAP_AT;
  const out = t >= OUT_AT;
  const which = Math.min(VERSIONS.length - 1, Math.max(0, Math.floor((t - SWAP_AT - 500) / STEP_MS)));
  const v = VERSIONS[which];
  const fade = (on: boolean): CSSProperties => ({
    opacity: on ? 1 : 0,
    transform: on ? "none" : "translateY(8px) scale(0.98)",
    transition: `opacity 500ms ${SETTLE}, transform 500ms ${SETTLE}`,
  });

  return (
    <CardPanel>
      <div ref={ref} aria-hidden className="mx-auto grid w-[72%] items-center [&>*]:col-start-1 [&>*]:row-start-1">
        {/* Before: the console's Start service button, in glass on the wash. */}
        <div style={fade(!started)}>
          <span
            className="label-caps flex h-11 w-full items-center justify-center gap-2 rounded-full bg-white/15 text-xs text-white ring-1 ring-white/30 backdrop-blur-md transition-transform duration-150"
            style={{ transform: t >= PRESS_AT && t < STARTING_AT ? "scale(0.96)" : undefined }}
          >
            {t >= STARTING_AT ? <LoaderCircle size={15} className="animate-spin" /> : <Play size={15} className="fill-current" />}
            {t >= STARTING_AT ? "Starting service" : "Start service"}
          </span>
        </div>

        {/* After: the translation follows the preacher by itself. */}
        <div className="text-white" style={fade(started && !out)}>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[13px] font-bold">Translation</p>
            <span className="inline-flex h-6 items-center gap-1 rounded-full bg-white/20 px-2 text-[11px] font-bold">
              <Zap size={11} className="fill-current" /> Auto
            </span>
          </div>
          <div className="mt-3 flex h-11 items-center gap-2 overflow-hidden rounded-full bg-white/15 pr-3 pl-4 ring-1 ring-white/25 backdrop-blur-sm">
            {/* Each new one rolls in from below. */}
            <span key={v.short} className="flex min-w-0 flex-1 items-baseline gap-2" style={{ animation: `rise-in 450ms ${SETTLE} both` }}>
              <span className="text-sm font-bold">{v.short}</span>
              <span className="truncate text-xs text-white/75">{v.name}</span>
            </span>
            <ChevronDown size={16} className="shrink-0 text-white/75" />
          </div>
        </div>
      </div>
    </CardPanel>
  );
}

// ---------------------------------------------------------------------------
// 2. Self-improving: progress counting up, with what it's learning along the
// way, after parloa.com's second card ("Agent Self-Improvement").

const LEARNING: [number, string][] = [
  [14, "Song library: 3 new songs added"],
  [41, "Learned: how your church sings 2 songs"],
  [66, "Updating song recognition"],
  [88, "Song recognition: updated"],
];
const IMPROVED = `${APP_NAME} AI improved · ready for Sunday`;
const percent = (n: number) => `${APP_NAME} AI Self-Improvement ${n}% Complete`;

interface Run {
  at: number;
  ms: number;
  from: number;
  to: number;
}
interface Line {
  at: number;
  /** A message, or the running percentage (null), or a fixed percentage. */
  text: string | null;
  fixed?: number;
}

// The whole loop laid out in time: the bar's runs, and the lines that swap in.
const SELF = (() => {
  const runs: Run[] = [];
  const lines: Line[] = [{ at: 0, text: null }];
  let t = 600;
  const run = (from: number, to: number, seconds: number) => {
    runs.push({ at: t, ms: seconds * 1000, from, to });
    t += seconds * 1000;
  };
  const show = (text: string | null, fixed?: number) => {
    lines.push({ at: t, text, fixed });
    t += 600;
  };
  let from = 0;
  for (const [step, message] of LEARNING) {
    run(from, step, 1.6 + (step - from) * 0.03);
    show(message);
    run(step, step + 4, 2.1);
    from = step + 4;
    show(null);
  }
  run(from, 100, 1.8);
  show(IMPROVED);
  const doneAt = t - 600;
  t += 3000;
  const doneUntil = t;
  show(null, 0);
  run(100, 0, 0.9);
  t += 800;
  return { runs, lines, doneAt, doneUntil, total: t };
})();

/** Where the bar is at a moment of the loop. */
function progressAt(t: number): number {
  let value = 0;
  for (const r of SELF.runs) {
    if (t < r.at) break;
    const x = Math.min(1, (t - r.at) / r.ms);
    value = r.from + (r.to - r.from) * (1 - (1 - x) ** 2);
  }
  return value;
}

export function SelfImprovingCard() {
  // With reduced motion it rests at 78%, as Parloa's does.
  const { ref, t } = usePlayback(SELF.total, SELF.lines[4].at + 900, 0);
  const p = progressAt(t);
  let index = 0;
  SELF.lines.forEach((l, i) => {
    if (t >= l.at) index = i;
  });
  const line = SELF.lines[index];
  const previous = index > 0 && t - line.at < 600 ? SELF.lines[index - 1] : null;
  const label = (l: Line, at: number) => (l.text ?? percent(l.fixed ?? Math.round(at)));
  const done = t >= SELF.doneAt && t < SELF.doneUntil;

  const row = (l: Line, key: string, motion: CSSProperties, text: string) => (
    <span key={key} className="absolute inset-x-0 top-0 flex items-center justify-center gap-1.5" style={motion}>
      <CircleCheck size={11} className={`shrink-0 text-white transition-[opacity,transform] duration-[600ms] ${done ? "scale-110 opacity-100" : "opacity-60"}`} />
      <span className="text-sheen text-[12px] leading-none tracking-[-0.02em] whitespace-nowrap tabular-nums">{text}</span>
    </span>
  );

  return (
    <CardPanel palette={NIGHT}>
      <div ref={ref} aria-hidden className="mx-auto w-[62%]">
        {/* The status line: the old one rises away as the new one comes in. */}
        <div className="relative h-3">
          {previous && row(previous, `out-${index}`, { animation: `line-out 450ms ease both` }, label(previous, p))}
          {row(line, `in-${index}`, previous ? { animation: `line-in 600ms ${SETTLE} both` } : {}, label(line, p))}
        </div>
        {/* The glass bar. */}
        <div
          className="relative mt-[14px] h-[10px] overflow-hidden rounded-full"
          style={{ background: "linear-gradient(169.5deg, rgb(255 255 255 / 0.2) 35%, rgb(255 255 255 / 0) 107%)", boxShadow: "inset 0 0 0 0.5px rgb(255 255 255 / 0.9)" }}
        >
          <div
            className="bar-sweep absolute inset-y-0 left-0 overflow-hidden rounded-full"
            style={{ width: `${p}%`, background: "linear-gradient(90deg, rgb(255 255 255 / 0.25), rgb(255 255 255 / 0.8) 60%, #fff)" }}
          />
        </div>
      </div>
    </CardPanel>
  );
}

// ---------------------------------------------------------------------------
// 3. Runs in your browser: the browsers in a row, each lighting up in turn.

const BROWSER_MS = 1400;

export function BrowsersCard() {
  const { ref, t } = usePlayback(BROWSERS.length * BROWSER_MS, 200, 0);
  const active = Math.floor(t / BROWSER_MS) % BROWSERS.length;
  const since = t - active * BROWSER_MS;
  const previous = since < 600 ? (active + BROWSERS.length - 1) % BROWSERS.length : null;
  const line = (i: number, key: string, motion: CSSProperties) => (
    <span key={key} className="absolute inset-x-0 top-0 flex items-center justify-center gap-1.5" style={motion}>
      <CircleCheck size={11} className="shrink-0 text-white" />
      <span className="text-sheen text-[12px] leading-none tracking-[-0.02em] whitespace-nowrap">Runs in {BROWSERS[i].name}</span>
    </span>
  );

  return (
    <CardPanel>
      <div ref={ref} aria-hidden className="mx-auto w-[80%]">
        <ul className="flex items-center justify-center gap-2">
          {BROWSERS.map((b, i) => {
            const on = i === active;
            return (
              <li
                key={b.id}
                className="grid aspect-square w-[14%] place-items-center rounded-full ring-1 backdrop-blur-sm"
                style={{
                  background: on ? "rgb(255 255 255 / 0.28)" : "rgb(255 255 255 / 0.12)",
                  boxShadow: on ? "0 8px 24px rgb(40 44 80 / 0.35)" : "none",
                  // The ring colour lives in --tw-ring-color.
                  ["--tw-ring-color" as string]: on ? "rgb(255 255 255 / 0.7)" : "rgb(255 255 255 / 0.25)",
                  opacity: on ? 1 : 0.55,
                  transform: on ? "translateY(-4px) scale(1.15)" : "none",
                  transition: `transform 600ms ${SETTLE}, opacity 600ms ${SETTLE}, background 600ms ${SETTLE}, box-shadow 600ms ${SETTLE}`,
                }}
              >
                <svg viewBox="0 0 24 24" className="h-[52%] w-[52%] fill-white">
                  <path d={b.path} />
                </svg>
              </li>
            );
          })}
        </ul>
        {/* Which one, rolling in as it changes. */}
        <div className="relative mt-6 h-3">
          {previous !== null && line(previous, `out-${active}`, { animation: "line-out 450ms ease both" })}
          {line(active, `in-${active}`, previous !== null ? { animation: `line-in 600ms ${SETTLE} both` } : {})}
        </div>
      </div>
    </CardPanel>
  );
}
