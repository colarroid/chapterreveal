"use client";

import { BookOpen, ChevronDown, ChevronLeft, ChevronRight, ExternalLink, GalleryVerticalEnd, Info, Keyboard, Languages, Lock, MessageCircle, Mic, Music, Palette, Presentation, Search, Square, Timer } from "lucide-react";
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
// as it is (the side bar; the mic bar with End service; Heard references and
// Preview, the live transcript under them; Today's Scriptures, the Bible and
// the members card down the right), following one sermon. Words arrive in the transcript
// one by one, grey until the line is finished, as in the console; a
// reference lights up as it's recognised, its card comes into Heard
// references, the verse goes up on the preview and the Bible opens at it.
//
// The window is drawn at one size and scaled to fit, so a phone sees the
// same picture, smaller. It rises a little into place as it scrolls into
// view (not with reduced motion).
//
// All the text is public domain: the KJV and the BSB (since 2023). The Greek
// word's meaning is STEPBible.org's (CC BY), credited on the slide as in the app.

type Action = { verse: "KJV" | "BSB" } | { word: true };
interface Line {
  text: string;
  /** What's recognised in it, and what that puts on screen. */
  cue?: string;
  action?: Action;
}

const SCRIPT: Line[] = [
  { text: "So this morning, turn with me to Romans chapter eight verse twenty eight.", cue: "Romans chapter eight verse twenty eight", action: { verse: "KJV" } },
  { text: "And we know that all things work together for good." },
  { text: "Let's read that again in the Berean Standard Bible.", cue: "Berean Standard Bible", action: { verse: "BSB" } },
  { text: "God works all things together for the good of those who love Him, who are called according to His purpose." },
  { text: "That word purpose, in the Greek it's prothesis. A plan set out ahead of time.", cue: "word purpose, in the Greek", action: { word: true } },
  { text: "God has a purpose for your life, and nothing you face this week is outside it." },
];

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
/** How many words in, the cue ends. */
const cueEnd = (line: Line) => (line.cue ? words(line.text.slice(0, line.text.indexOf(line.cue) + line.cue.length)).length : 0);

// When each line starts, and when its cue acts.
const TIMING = (() => {
  let at = 1600;
  return SCRIPT.map((line) => {
    const start = at;
    at += words(line.text).length * WORD_MS + PAUSE_MS;
    return { start, actsAt: line.cue ? start + cueEnd(line) * WORD_MS + TO_SCREEN : Infinity };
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
const WIDTH = 1280;
const BODY = 720;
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

/** A heard reference's card, as the console draws it (scriptures/cards.tsx). */
function Card({ label, note, text, up, fresh }: { label: string; note: string; text: string; up: boolean; fresh: boolean }) {
  return (
    <div
      className={`rounded-lg p-4 transition-[box-shadow,background-color] duration-[var(--speed-lg)] ${up ? "bg-surface-2 shadow-[inset_0_0_0_2px_var(--accent-fill)]" : "bg-surface-2"} ${fresh ? "animate-[card-in_420ms_cubic-bezier(0.2,0,0,1)_both]" : ""}`}
    >
      <p className="flex items-center gap-2 text-lg leading-tight font-bold">
        {label}
        {up && <Chip tone="ok">On screen</Chip>}
      </p>
      <p className="mt-1 line-clamp-2 font-serif text-[15px] leading-snug text-muted">{text}</p>
      <div className="mt-3 flex items-center gap-2">
        <SignalBars level={3} label="Sure" />
        <Chip>{note}</Chip>
        {!up && <span className="label-caps ml-auto inline-flex h-8 items-center rounded-full bg-accent-fill px-4 text-[11px] text-on-accent">Show</span>}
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
  const { ref, t } = usePlayback(LOOP_MS, TIMING[2].actsAt + 1500, 0);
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
  const translation = now && "verse" in now ? now.verse : acted.some((i) => (SCRIPT[i].action as { verse?: string }).verse === "BSB") ? "BSB" : "KJV";
  const slide: Slide | null = !now ? null : "verse" in now ? { label: "Romans 8:28", lines: [{ verse: 28, text: verse28(now.verse) }], translation: now.verse } : PURPOSE;
  const onAir = !!slide;
  // The newest card first, as in the console.
  const cards = acted
    .map((i) => {
      const a = SCRIPT[i].action!;
      return "verse" in a
        ? { key: i, label: "Romans 8:28", note: a.verse, text: verse28(a.verse) }
        : { key: i, label: "purpose", note: "Greek", text: "πρόθεσις (prothesis): a setting forth; a purpose. Romans 8:28" };
    })
    .reverse();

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
            className="demo-console console overflow-hidden rounded-[14px] bg-[var(--page)] text-ink shadow-[0_2px_6px_rgba(0,0,0,0.12),0_30px_80px_-20px_rgba(0,0,0,0.45)] ring-1 ring-line-strong transition-transform duration-150 ease-out"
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
                  <SideButton>
                    <Keyboard size={18} />
                  </SideButton>
                  <span className="grid h-11 w-11 place-items-center rounded-full bg-surface-3 font-mono text-[12px] font-medium tracking-[0.04em]">GC</span>
                </span>
              </nav>

              <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_300px] gap-4 py-4 pr-4">
                <div className="flex min-h-0 flex-col gap-4">
                  {/* The mic bar: the desk's feed, its level filling the picker; End service on the right. */}
                  <div className="flex items-center gap-4 card px-4 py-3">
                    <span className="relative isolate flex h-9 w-60 items-center gap-2 overflow-hidden rounded-full bg-surface-2 pr-4 pl-4">
                      <span aria-hidden className="absolute inset-y-0 left-0 -z-10 bg-accent-fill/20 transition-[width] duration-150" style={{ width: `${current >= 0 ? 34 + 22 * Math.abs(Math.sin(t / 310)) : 0}%` }} />
                      <Mic size={16} className="shrink-0 text-muted" />
                      <span className="flex-1 truncate font-mono text-[12.5px] font-medium">Sound desk (USB audio)</span>
                      <ChevronDown size={15} className="text-muted" />
                    </span>
                    <span className="label-caps ml-auto inline-flex h-9 items-center gap-2 rounded-full bg-negative px-4 text-[11px] text-white">
                      <Square size={11} className="fill-current" /> End service
                    </span>
                  </div>

                  <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-4">
                    <Panel title="Heard references" right={<span className="flex items-center gap-1.5 text-xs whitespace-nowrap text-faint"><Kbd>Alt</Kbd> + <Kbd>1</Kbd> to <Kbd>9</Kbd> to show</span>}>
                      {cards.length ? (
                        <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden px-4 pb-4">
                          {cards.map((c, i) => (
                            <Card key={c.key} label={c.label} note={c.note} text={c.text} up={i === 0} fresh={i === 0} />
                          ))}
                        </div>
                      ) : (
                        <div className="flex flex-1 flex-col items-center justify-center px-6 pb-8 text-center">
                          <ListeningOrb size={96} />
                          <p className="mt-3 text-sm text-muted">Verses appear here as they&apos;re spoken.</p>
                        </div>
                      )}
                    </Panel>

                    <Panel
                      title="Preview"
                      right={
                        <span className="flex items-center gap-2">
                          <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-surface-2 pr-1.5 pl-2.5 font-mono text-[11px] font-medium tracking-[0.06em] uppercase">
                            Live <Kbd>L</Kbd> <SwitchTrack on tone="live" small />
                          </span>
                          <Info size={15} className="text-faint" />
                        </span>
                      }
                    >
                      <div className="flex flex-1 flex-col justify-center px-4">
                        <div className={`relative aspect-video w-full overflow-hidden rounded-lg shadow-pop transition-shadow ${onAir ? "ring-2 ring-negative" : "ring-1 ring-line"}`}>
                          <SlideView slide={slide} visible={onAir} theme={LOOK} />
                          {!onAir && <span className="absolute inset-0 grid place-items-center bg-black text-xs font-semibold text-white/35">Screen is clear</span>}
                          {onAir && (
                            <span className="absolute top-2 left-2 flex items-center gap-1.5">
                              <span className="rounded bg-negative px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-white uppercase">Live</span>
                              <span className="inline-flex h-[19px] items-center gap-1 rounded bg-black/55 px-1.5 text-[10px] font-bold text-accent-fill tabular-nums ring-1 ring-white/15">
                                <Timer size={11} /> {(TO_SCREEN / 1000).toFixed(2)} s
                              </span>
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 px-4 pt-3 pb-4">
                        {/* Word study: on while the Greek word is up, as in the console. */}
                        <span
                          className={`inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold whitespace-nowrap transition-colors duration-[var(--speed-lg)] ${
                            now && "word" in now ? "bg-accent-fill/15 text-accent" : "text-muted"
                          }`}
                        >
                          <Languages size={15} /> {now && "word" in now ? "Hebrew/Greek on" : "Hebrew/Greek"}
                        </span>
                        <span className="ml-auto grid h-10 w-10 place-items-center rounded-full text-muted">
                          <ExternalLink size={16} />
                        </span>
                        <span className="label-caps inline-flex h-10 items-center gap-2 rounded-full px-4 text-[11px] shadow-[inset_0_0_0_1px_var(--line-strong)]">
                          <Palette size={14} /> Design
                        </span>
                        <span className="label-caps inline-flex h-10 items-center gap-2 rounded-full bg-accent-fill px-4 text-[11px] text-on-accent">
                          <Presentation size={14} /> Project
                        </span>
                      </div>
                    </Panel>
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

                {/* Down the right: today's plan, the Bible, the members card. */}
                <div className="flex min-h-0 flex-col gap-4">
                  <section className="card p-3">
                    <h3 className="console-title px-1">Today&apos;s scriptures</h3>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {["Romans 8:28", "Jeremiah 29:11", "Ephesians 1:11"].map((r, i) => (
                        <span key={r} className={`inline-flex h-7 items-center rounded-full px-2.5 text-xs font-semibold ${i === 0 && now ? "bg-accent-fill/15 text-accent" : "bg-surface-2 text-muted"}`}>
                          {r}
                        </span>
                      ))}
                    </div>
                  </section>

                  <section className="flex min-h-0 flex-1 flex-col gap-3 card p-3">
                    <div className="flex items-center gap-2 px-1 pt-1">
                      <h3 className="console-title">Bible</h3>
                      <span className="ml-auto inline-flex h-9 w-28 items-center justify-between rounded-full bg-surface-2 pr-3 pl-4 font-mono text-[12.5px] font-medium">
                        {translation} <ChevronDown size={15} className="text-muted" />
                      </span>
                    </div>
                    <div className="flex h-11 items-center gap-2 rounded-xl bg-surface-2 px-3 text-sm text-faint">
                      <Search size={16} /> <span className="flex-1 truncate">Find a verse, e.g. John 3 16</span> <Kbd>/</Kbd>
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
                            <span className="line-clamp-3">{text}</span>
                          </p>
                        ))}
                      </div>
                    </div>
                  </section>

                  <section className="shrink-0 overflow-hidden card">
                    <div className="flex items-center gap-3 p-3">
                      <QrCode value="https://reedark.com/c/grace" label="QR code for church members to sign up" className="h-[72px] w-[72px] shrink-0 rounded-md ring-1 ring-line" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-muted">For church members</p>
                        <p className="mt-0.5 text-sm leading-snug font-bold">Scan to read our sermons on your phone</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 border-t border-line px-3 py-2">
                      <span className="text-[11px] text-muted">Ready offline</span>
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
        A sermon heard live: Romans 8:28 recognised and put on screen in the KJV, then the BSB, then the Greek word for purpose.
      </span>
    </div>
  );
}
