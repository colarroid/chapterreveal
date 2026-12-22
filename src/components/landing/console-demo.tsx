"use client";

import {
  ArrowUp,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleCheck,
  ExternalLink,
  EyeOff,
  GalleryVerticalEnd,
  Info,
  Keyboard,
  Languages,
  ListOrdered,
  Lock,
  MessageCircle,
  Mic,
  Monitor,
  MonitorUp,
  Music,
  Palette,
  Pencil,
  Plus,
  Presentation,
  Search,
  Square,
  Timer,
  Undo2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { ListeningOrb } from "@/components/listening-orb";
import { QrCode } from "@/components/qr-code";
import { SwitchTrack } from "@/components/motion";
import { SlideView } from "@/components/slide-view";
import { Chip, Kbd, SignalBars } from "@/components/ui";
import { PRESETS, type DisplayTheme } from "@/lib/display/theme";
import type { Slide } from "@/lib/scripture/bible";
import { usePlayback, useReducedMotion } from "./use-playback";

// The home page's "in action" panel: the Scriptures console in a browser
// window, in the website's light or dark look (globals.css, .demo-console), built from the console's own pieces and laid out
// as it is (the side bar; the mic bar with End service; Heard references, the
// sermon points at its top, and Preview, the live transcript under them; the
// Bible with Today's scriptures, and the members card, down the right),
// following one sermon. Words arrive in the transcript one by one, grey until
// the line is finished, as in the console; a reference lights up as it's
// recognised, its card comes into Heard references, the verse goes up on the
// preview and the Bible opens at it; a point joins the list and goes up too.
//
// The window is drawn at one size and scaled to fit, so a phone sees the
// same picture, smaller. It rises a little into place as it scrolls into
// view (not with reduced motion).
//
// All the text is public domain: the KJV and the BSB (since 2023). The Greek
// word's meaning is STEPBible.org's (CC BY), credited on the slide as in the app.

type Action = { verse: "KJV" | "BSB" } | { word: true } | { point: number };
interface Line {
  text: string;
  /** What's recognised in it, and what that puts on screen. */
  cue?: string;
  action?: Action;
}

const SCRIPT: Line[] = [
  { text: "So this morning, turn with me to Romans chapter eight verse twenty eight.", cue: "Romans chapter eight verse twenty eight", action: { verse: "KJV" } },
  { text: "And we know that all things work together for good." },
  { text: "My first point is, God is still working.", action: { point: 0 } },
  { text: "Let's read that again in the Berean Standard Bible.", cue: "Berean Standard Bible", action: { verse: "BSB" } },
  { text: "That word purpose, in the Greek it's prothesis. A plan set out ahead of time.", cue: "word purpose, in the Greek", action: { word: true } },
  { text: "So my second point, God has a plan.", action: { point: 1 } },
  { text: "And nothing you face this week is outside it." },
];
/** The points, as the console words them from what was said. */
const POINTS = ["God is still working", "God has a plan"];
const pointSlide = (i: number): Slide => ({ kind: "text", point: true, label: `Point ${i + 1}`, heading: `Point ${i + 1}`, lines: [{ verse: 0, text: POINTS[i] }], translation: "" });

/** Romans 8:26-30, for the Bible panel. */
const ROMANS_8: Record<"KJV" | "BSB", [number, string][]> = {
  KJV: [
    [26, "Likewise the Spirit also helpeth our infirmities: for we know not what we should pray for as we ought: but the Spirit itself maketh intercession for us with groanings which cannot be uttered."],
    [27, "And he that searcheth the hearts knoweth what is the mind of the Spirit, because he maketh intercession for the saints according to the will of God."],
    [28, "And we know that all things work together for good to them that love God, to them who are the called according to his purpose."],
    [29, "For whom he did foreknow, he also did predestinate to be conformed to the image of his Son, that he might be the firstborn among many brethren."],
    [30, "Moreover whom he did predestinate, them he also called: and whom he called, them he also justified: and whom he justified, them he also glorified."],
  ],
  BSB: [
    [26, "In the same way, the Spirit helps us in our weakness. For we do not know how we ought to pray, but the Spirit Himself intercedes for us with groans too deep for words."],
    [27, "And He who searches our hearts knows the mind of the Spirit, because the Spirit intercedes for the saints according to the will of God."],
    [28, "And we know that God works all things together for the good of those who love Him, who are called according to His purpose."],
    [29, "For those God foreknew, He also predestined to be conformed to the image of His Son, so that He would be the firstborn among many brothers."],
    [30, "And those He predestined, He also called; those He called, He also justified; those He justified, He also glorified."],
  ],
};
const verse28 = (t: "KJV" | "BSB") => ROMANS_8[t].find(([v]) => v === 28)![1];

/** "Purpose" in Romans 8:28, as word study puts it up (lib/scripture/words.ts). */
const PURPOSE: Slide = {
  kind: "word",
  label: "Romans 8:28",
  heading: "purpose",
  lines: [{ verse: 28, text: "a setting forth; a purpose" }],
  translation: "",
  copyright: "Hebrew and Greek: STEPBible.org (CC BY)",
  word: { lemma: "πρόθεσις", xlit: "prothesis", strong: "G4286", gloss: "purpose", lang: "greek" },
};

/** Time per word, as preached. */
const WORD_MS = 230;
/** A breath between lines. */
const PAUSE_MS = 700;
/** From the words being heard to the screen. */
const TO_SCREEN = 420;

const words = (s: string) => s.split(" ");
/** How many words in, the cue ends (a point is known once its line is said). */
const cueEnd = (line: Line) => (line.cue ? words(line.text.slice(0, line.text.indexOf(line.cue) + line.cue.length)).length : words(line.text).length);

// When each line starts, and when its cue acts.
const TIMING = (() => {
  let at = 1600;
  return SCRIPT.map((line) => {
    const start = at;
    at += words(line.text).length * WORD_MS + PAUSE_MS;
    return { start, actsAt: line.action ? start + cueEnd(line) * WORD_MS + TO_SCREEN : Infinity };
  });
})();
const LOOP_MS = TIMING.at(-1)!.start + words(SCRIPT.at(-1)!.text).length * WORD_MS + 4000;

/** The church's look for scripture: black, with the faintest slow drift, the words in Geist at its bold weight. */
const LOOK: DisplayTheme = {
  ...PRESETS.find((p) => p.id === "classic")!.theme,
  font: "sans",
  shadow: false,
  background: { type: "gradient", from: "#161616", to: "#000000", angle: 135, animate: true },
};

/** The window as drawn, before it's scaled to fit: the console at a laptop's size, and the browser's bar over it. */
const WIDTH = 1360;
const BODY = 780;
const CHROME = 44;

/**
 * One line of the transcript, as the console draws it: one flowing paragraph,
 * the words still being heard in grey, a recognised reference lit.
 */
function HeardLine({ line, count, latest, lit }: { line: Line; count: number; latest: boolean; lit: boolean }) {
  const all = words(line.text).slice(0, count);
  const end = cueEnd(line);
  const from = end - (line.cue ? words(line.cue).length : 0);
  const show = lit && line.cue && all.length >= end;
  return (
    <span className={latest ? "text-muted" : ""}>
      {show ? (
        <>
          {all.slice(0, from).join(" ")}
          {from > 0 && " "}
          <mark className="rounded bg-accent-fill/20 px-0.5 font-semibold text-accent">{all.slice(from, end).join(" ")}</mark>
          {all.length > end && " "}
          {all.slice(end).join(" ")}
        </>
      ) : (
        all.join(" ")
      )}{" "}
    </span>
  );
}

/** A panel of the console: a card, its title in the console's small capitals, what's on its right. */
function Panel({ title, right, className = "", children }: { title: React.ReactNode; right?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <section className={`flex min-h-0 flex-col card ${className}`}>
      <div className="flex h-12 shrink-0 items-center justify-between gap-3 px-4">
        <h3 className="console-title truncate whitespace-nowrap">{title}</h3>
        {right}
      </div>
      {children}
    </section>
  );
}

/** An icon button, drawn only (nothing in the window can be pressed). */
function Icon({ size = "h-9 w-9", className = "", children }: { size?: string; className?: string; children: React.ReactNode }) {
  return <span className={`grid shrink-0 place-items-center rounded-full text-muted ${size} ${className}`}>{children}</span>;
}

/** The sermon points, at the top of Heard references (scriptures/console.tsx): the switch, then each point as it's heard. */
function SermonPoints({ count, up }: { count: number; up: number | null }) {
  return (
    <div className="border-y border-line py-1">
      <div className="flex items-center gap-1 pt-1.5 pr-1 pb-0.5 pl-3">
        <p className="console-action flex min-w-0 flex-1 items-center gap-2 text-accent">
          <ListOrdered size={14} /> Sermon points
          {count > 0 && <span className="console-label text-faint tabular-nums">{count}</span>}
        </p>
        {count > 1 && <span className="shrink-0 px-2 py-1 console-action text-accent">Show all</span>}
        <span className="inline-flex shrink-0 items-center gap-1 px-2 py-1 console-action text-accent">
          <Plus size={13} /> Add
        </span>
      </div>
      <div className="flex w-full items-center gap-2.5 px-3 py-2">
        <Presentation size={16} className="shrink-0 text-accent" />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block text-[13px] font-bold">Show on main screen</span>
          <span className="block text-xs text-muted">Points appear alongside scriptures</span>
        </span>
        <SwitchTrack on />
      </div>
      <div className="divide-y divide-line">
        {POINTS.slice(0, count).map((title, i) => (
          <div
            key={title}
            className={`flex animate-[card-in_420ms_cubic-bezier(0.2,0,0,1)_both] items-center gap-2 py-1.5 pr-1 text-sm transition-colors ${count > 1 ? "pl-1" : "pl-3"} ${up === i ? "bg-accent-fill/15" : ""}`}
          >
            {count > 1 && (
              <span className="flex shrink-0 flex-col text-faint">
                <ChevronUp size={13} className={`mx-0.5 ${i === 0 ? "opacity-30" : ""}`} />
                <ChevronDown size={13} className={`mx-0.5 ${i === count - 1 ? "opacity-30" : ""}`} />
              </span>
            )}
            <span className="min-w-0 flex-1 leading-snug">
              <b>Point {i + 1}</b> · {title}
            </span>
            <Icon>
              <Pencil size={13} />
            </Icon>
            <span className="shrink-0 px-2 py-1 console-action text-accent">{up === i ? "Take off" : "Show"}</span>
            <Icon>
              <X size={14} />
            </Icon>
          </div>
        ))}
      </div>
    </div>
  );
}

/** A heard reference's card, as the console draws it (scriptures/cards.tsx). */
function Card({ label, text }: { label: string; text: string }) {
  return (
    <div className="animate-[card-in_420ms_cubic-bezier(0.2,0,0,1)_both] rounded-lg bg-surface-2 p-4 shadow-[inset_0_0_0_1px_var(--accent-fill)]">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-lg leading-tight font-bold">
            {label}
            <Chip tone="ok">On screen</Chip>
          </p>
          <p className="mt-1 line-clamp-2 font-serif text-[15px] leading-snug text-muted">{text}</p>
        </div>
        <Icon size="h-8 w-8" className="-mt-1 -mr-1">
          <X size={16} />
        </Icon>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <SignalBars level={3} label="Clear" />
      </div>
    </div>
  );
}

/** A round button of the side bar, as the app draws it (header.tsx). */
function SideButton({ on = false, children }: { on?: boolean; children: React.ReactNode }) {
  return <span className={`grid h-11 w-11 place-items-center rounded-full ${on ? "bg-ink text-bg shadow-card" : "bg-bg text-ink shadow-card ring-1 ring-line"}`}>{children}</span>;
}

/**
 * The window rises a little and grows into place as it comes into view.
 * Written straight onto `win`'s style on each scroll frame, not through React:
 * re-rendering the whole console for every frame of a scroll made the page
 * drag on slower computers. Flat (no 3D: Safari clips a tilted window).
 * Settled with reduced motion.
 */
function useSettle(frame: React.RefObject<HTMLElement | null>, win: React.RefObject<HTMLElement | null>) {
  const reduced = useReducedMotion();
  useEffect(() => {
    const place = (p: number) => {
      win.current?.style.setProperty("transform", `translateY(${Math.round((1 - p) * 40)}px) scale(${(0.94 + 0.06 * p).toFixed(4)})`);
    };
    if (reduced) return place(1);
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = frame.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      // Settled once its top is a third of the way up the screen.
      place(Math.min(1, Math.max(0, (vh - r.top) / (vh * 0.66))));
    };
    const on = () => (raf ||= requestAnimationFrame(update));
    update();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => {
      window.removeEventListener("scroll", on);
      window.removeEventListener("resize", on);
      cancelAnimationFrame(raf);
    };
  }, [frame, win, reduced]);
}

export function ConsoleDemo() {
  // From the beginning of the sermon; with reduced motion it rests just after the switch to the BSB.
  const { ref, t } = usePlayback(LOOP_MS, TIMING[3].actsAt + 1500, 0);
  const frame = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setScale(e.contentRect.width / WIDTH));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const win = useRef<HTMLDivElement>(null);
  useSettle(frame, win);

  // Where the sermon is: the lines heard so far, and what's been recognised.
  let current = -1;
  TIMING.forEach((x, i) => {
    if (t >= x.start) current = i;
  });
  const acted = SCRIPT.map((line, i) => (line.action && t >= TIMING[i].actsAt ? i : -1)).filter((i) => i >= 0);
  const now = acted.length ? SCRIPT[acted.at(-1)!].action! : null;
  const translation = acted.some((i) => (SCRIPT[i].action as { verse?: string }).verse === "BSB") ? "BSB" : "KJV";
  const slide: Slide | null = !now ? null : "verse" in now ? { label: "Romans 8:28", lines: [{ verse: 28, text: verse28(now.verse) }], translation: now.verse } : "point" in now ? pointSlide(now.point) : PURPOSE;
  const onAir = !!slide;
  const word = !!now && "word" in now;
  const pointUp = now && "point" in now ? now.point : null;
  const points = acted.filter((i) => "point" in SCRIPT[i].action!).length;

  return (
    <div ref={ref} className="relative">
      {/* A soft glow behind the window: a gradient, not a blur filter (cheap to draw while scrolling). */}
      <div aria-hidden className="pointer-events-none absolute inset-x-[5%] top-[10%] h-3/4 bg-[radial-gradient(ellipse_at_center,rgb(30_215_96/0.18),transparent_65%)]" />
      <div ref={frame} className="relative" style={{ height: scale ? (BODY + CHROME) * scale : undefined, aspectRatio: scale ? undefined : `${WIDTH} / ${BODY + CHROME}` }}>
        <div
          aria-label="The ReedArk Scriptures console during a sermon"
          role="img"
          className="absolute top-0 left-0 origin-top-left"
          style={{ width: WIDTH, transform: `scale(${scale || 0.0001})`, visibility: scale ? undefined : "hidden" } as CSSProperties}
        >
          <div
            className="demo-console console overflow-hidden rounded-14 bg-[var(--page)] text-ink shadow-[0_2px_6px_rgba(0,0,0,0.12),0_30px_80px_-20px_rgba(0,0,0,0.45)] ring-1 ring-line-strong transition-transform duration-150 ease-out"
            ref={win}
            style={{ transformOrigin: "50% 0%" }}
          >
            {/* The browser's bar: the window's dots, and where the console is. */}
            <div className="relative flex items-center border-b border-line bg-surface-2 px-4" style={{ height: CHROME }}>
              <span className="flex gap-2">
                <span className="h-3 w-3 rounded-full bg-[#ff5f57]" />
                <span className="h-3 w-3 rounded-full bg-[#febc2e]" />
                <span className="h-3 w-3 rounded-full bg-[#28c840]" />
              </span>
              <span className="absolute left-1/2 flex h-7 w-[420px] -translate-x-1/2 items-center justify-center gap-1.5 rounded-md bg-bg text-[13px] text-muted ring-1 ring-line">
                <Lock size={11} /> app.reedark.com/scriptures
              </span>
            </div>

            {/* The console: the side bar, then its two columns. */}
            <div className="flex" style={{ height: BODY }}>
              <nav className="flex w-[76px] shrink-0 flex-col items-center py-4">
                <span className="grid h-12 w-12 place-items-center">
                  <BrandLogo className="h-[26px]" mark />
                </span>
                <span className="my-auto flex flex-col gap-2.5">
                  <SideButton on>
                    <BookOpen size={18} />
                  </SideButton>
                  <SideButton>
                    <Music size={18} />
                  </SideButton>
                  <SideButton>
                    <GalleryVerticalEnd size={18} />
                  </SideButton>
                </span>
                <span className="flex flex-col items-center gap-2.5">
                  <span className="grid h-11 w-11 place-items-center rounded-full bg-negative text-white shadow-card">
                    <Square size={13} className="fill-current" />
                  </span>
                  <SideButton>
                    <Keyboard size={18} />
                  </SideButton>
                  <span className="grid h-11 w-11 place-items-center rounded-full bg-surface-3 font-mono text-[12px] font-medium tracking-[0.04em]">GC</span>
                </span>
              </nav>

              <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_340px] gap-4 py-4 pr-4">
                <div className="flex min-h-0 flex-col gap-4">
                  {/* The mic bar: the desk's feed, its level filling the picker; End service on the right. */}
                  <div className="flex items-center gap-4 card px-4 py-3">
                    <span className="relative isolate flex h-9 w-80 items-center gap-2 overflow-hidden rounded-full bg-surface-2 pr-4 pl-4">
                      <span aria-hidden className="absolute inset-y-0 left-0 -z-10 bg-accent-fill/20 transition-[width] duration-150" style={{ width: `${current >= 0 ? 34 + 22 * Math.abs(Math.sin(t / 310)) : 0}%` }} />
                      <Mic size={16} className="shrink-0 text-muted" />
                      <span className="flex-1 truncate font-mono text-[12.5px] font-medium">Sound desk (USB audio)</span>
                      <ChevronDown size={15} className="text-muted" />
                    </span>
                    <span className="label-caps ml-auto inline-flex h-9 items-center gap-2 bg-negative px-4 text-white">
                      <Square size={11} className="fill-current" /> End service
                    </span>
                  </div>

                  <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1.22fr)] gap-4">
                    <Panel title="Heard references">
                      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden px-3 pb-3 *:shrink-0">
                        <SermonPoints count={points} up={pointUp} />
                        {onAir ? (
                          <Card key={translation} label="Romans 8:28" text={verse28(translation)} />
                        ) : (
                          <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-6 text-center">
                            <ListeningOrb size={96} />
                            <p className="mt-3 text-sm text-muted">Verses appear here as they&apos;re spoken.</p>
                          </div>
                        )}
                      </div>
                    </Panel>

                    <section className="flex min-h-0 flex-col card">
                      <div className="flex h-14 shrink-0 items-center gap-3 px-4">
                        <span className="console-action inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-surface-2 px-2.5">
                          <EyeOff size={13} /> Hide content <Kbd>Esc</Kbd>
                        </span>
                        {/* The screens following, and how quickly. */}
                        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold whitespace-nowrap text-muted tabular-nums">
                          <Monitor size={13} /> 2 <span className="text-accent">· 0.04 s</span>
                        </span>
                        <span className="ml-auto flex items-center gap-2">
                          <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-surface-2 pr-1.5 pl-2.5 font-mono text-[11px] font-medium tracking-[0.06em] uppercase">
                            Live <Kbd>L</Kbd> <SwitchTrack on tone="live" small />
                          </span>
                          <Info size={15} className="text-faint" />
                        </span>
                      </div>
                      <div className="flex min-h-0 flex-1 flex-col px-4 pb-4">
                        <div className="flex min-h-0 flex-1 flex-col justify-center">
                          <div className={`corners-plain relative aspect-video w-full overflow-hidden rounded-lg shadow-pop transition-shadow ring-1 ${onAir ? "ring-negative" : "ring-line"}`}>
                            <SlideView slide={slide} visible={onAir} theme={LOOK} />
                            {!onAir && <span className="absolute inset-0 grid place-items-center bg-black text-xs font-semibold text-white/35">Screen is clear</span>}
                            {onAir && (
                              <span className="absolute top-2 left-2 flex items-center gap-1.5">
                                <span className="rounded bg-negative px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-white uppercase">Live</span>
                                {pointUp === null && (
                                  <span className="inline-flex h-[19px] items-center gap-1 rounded bg-black/55 px-1.5 text-[10px] font-bold text-accent-fill tabular-nums ring-1 ring-white/15">
                                    <Timer size={11} /> {(TO_SCREEN / 1000).toFixed(2)} s
                                  </span>
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                        {/* The stepper, back, and word study once there's a verse; then the projector and Design. */}
                        <div className="mt-3 flex h-10 shrink-0 items-center gap-2">
                          {onAir && (
                            <>
                              <span className="inline-flex h-10 shrink-0 items-center rounded-full bg-surface-2 p-0.5">
                                <Icon className="text-ink!">
                                  <ChevronLeft size={18} />
                                </Icon>
                                <span className="min-w-[88px] text-center text-sm font-bold tabular-nums">Romans 8:28</span>
                                <Icon className="text-ink!">
                                  <ChevronRight size={18} />
                                </Icon>
                              </span>
                              {acted.length > 1 && (
                                <Icon>
                                  <Undo2 size={16} />
                                </Icon>
                              )}
                              {/* Word study: on while the Greek word is up. */}
                              <Icon className={word ? "bg-accent-fill/15 text-accent!" : ""}>
                                <Languages size={15} />
                              </Icon>
                            </>
                          )}
                          <span className="ml-auto flex items-center gap-1">
                            <Icon>
                              <ExternalLink size={16} />
                            </Icon>
                            <span className="label-caps inline-flex h-10 items-center gap-2 bg-accent-fill px-4 text-on-accent">
                              <Presentation size={16} /> Project
                            </span>
                            <span className="label-caps inline-flex h-10 items-center px-3 shadow-[inset_0_0_0_1px_var(--line-strong)]">
                              <Palette size={14} />
                            </span>
                          </span>
                        </div>
                      </div>
                    </section>
                  </div>

                  <Panel title="Live transcript" className="shrink-0">
                    {/* As the console's: one paragraph running on, the newest at the bottom, older lines out of view at the top. */}
                    <div className="flex h-24 flex-col justify-end overflow-hidden px-4 pb-3 text-[15px] leading-relaxed">
                      {current < 0 ? (
                        <p className="text-faint">Waiting for speech.</p>
                      ) : (
                        <p>
                          {SCRIPT.slice(0, current + 1).map((line, i) => {
                            const count = Math.max(0, Math.min(words(line.text).length, Math.floor((t - TIMING[i].start) / WORD_MS)));
                            return <HeardLine key={i} line={line} count={count} latest={i === current} lit={t >= TIMING[i].actsAt - TO_SCREEN} />;
                          })}
                        </p>
                      )}
                    </div>
                  </Panel>
                </div>

                {/* Down the right: the Bible, with today's plan and the search over the chapter, then the members card. */}
                <div className="flex min-h-0 flex-col gap-4">
                  <section className="flex min-h-0 flex-1 flex-col gap-3 card p-3">
                    <div className="flex items-center gap-2 px-1 pt-1">
                      <h3 className="console-title">Bible</h3>
                      <span className="ml-auto inline-flex h-9 w-28 items-center justify-between rounded-full bg-surface-2 px-4 text-sm font-bold">
                        {translation} <ChevronDown size={16} className="text-muted" />
                      </span>
                    </div>
                    <div>
                      <div className="flex items-center gap-2 rounded-lg bg-surface-2 p-2">
                        <BookOpen size={16} className="ml-1 shrink-0 text-muted" />
                        <span className="today-title pl-3 leading-tight">Today&apos;s scriptures</span>
                        <Info size={15} className="text-faint" />
                        <Icon size="h-8 w-8" className="ml-auto">
                          <Plus size={16} />
                        </Icon>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {["Romans 8:28", "Ephesians 1:11"].map((r) => (
                          <span key={r} className="inline-flex h-8 items-center gap-2 rounded-full bg-surface-2 pr-2.5 pl-3 text-xs font-bold ring-1 ring-line">
                            {r} <X size={12} className="text-muted" />
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="inset-field flex h-10 shrink-0 items-center gap-2 rounded-xl bg-surface-2 pr-1 pl-3">
                      <Search size={17} className="shrink-0 text-muted" />
                      <span className="flex-1 truncate text-[15px] text-faint">Find a verse, e.g. John 3 16</span>
                      <Kbd>/</Kbd>
                      <span className="ml-1 grid h-8 w-8 place-items-center rounded-lg bg-surface-3 text-faint">
                        <ArrowUp size={16} />
                      </span>
                    </div>
                    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg bg-surface-2">
                      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-line pr-1.5 pl-4">
                        <span className="font-bold whitespace-nowrap">Romans 8</span>
                        <ChevronLeft size={16} className="ml-auto text-muted" />
                        <ChevronRight size={16} className="text-muted" />
                      </div>
                      <div className="min-h-0 flex-1 space-y-0.5 overflow-hidden p-1.5">
                        {ROMANS_8[translation].filter(([v]) => v >= 27).map(([v, text]) => (
                          <p
                            key={v}
                            className={`flex gap-3 rounded-md px-2.5 py-1.5 text-sm leading-snug transition-colors duration-[var(--speed-lg)] ${
                              v === 28 && now ? "bg-accent-fill/15 text-ink shadow-[inset_0_0_0_1px_var(--accent-fill)]" : "text-muted"
                            }`}
                          >
                            <span className={`w-6 shrink-0 text-right text-xs font-bold tabular-nums ${v === 28 && now ? "text-accent" : "text-faint"}`}>{v}</span>
                            <span className="line-clamp-3 font-serif">{text}</span>
                          </p>
                        ))}
                      </div>
                    </div>
                  </section>

                  <section className="shrink-0 overflow-hidden card">
                    <div className="flex items-center gap-3 p-3">
                      <QrCode value="https://reedark.com/c/grace" label="QR code for church members to sign up" className="h-[84px] w-[84px] shrink-0 rounded-md ring-1 ring-line" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-muted">For church members</p>
                        <p className="mt-0.5 text-sm leading-snug font-bold">Scan to read our sermons on your phone</p>
                        <span className="mt-2 flex gap-1.5">
                          <span className="inline-flex h-7 items-center rounded-md bg-surface-2 px-2.5 text-xs font-semibold">Learn more</span>
                          <span className="inline-flex h-7 items-center gap-1.5 rounded-md bg-surface-2 px-2.5 text-xs font-semibold">
                            <MonitorUp size={13} /> Project
                          </span>
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 border-t border-line px-3 py-2">
                      <span className="flex items-center gap-1.5">
                        <span className="h-1.5 w-5 rounded-full bg-ink" />
                        <span className="h-1.5 w-1.5 rounded-full bg-ink/25" />
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                        <CircleCheck size={11} className="text-accent" /> Ready offline
                      </span>
                      <span className="ml-auto inline-flex h-7 items-center gap-1.5 rounded-full bg-black px-3 font-mono text-[11px] font-medium tracking-[0.06em] text-white uppercase ring-1 ring-line-strong">
                        <MessageCircle size={13} className="fill-[#25d366] text-[#25d366]" /> Get help
                      </span>
                    </div>
                  </section>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* The microphone, for screen readers: what the demo is showing. */}
      <span className="sr-only">
        A sermon heard live: Romans 8:28 recognised and put on screen in the KJV, then the first point, the verse in the BSB, the Greek word for purpose, and the second point.
      </span>
    </div>
  );
}
