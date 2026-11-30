"use client";

import { ProjectorScreen } from "@phosphor-icons/react";
import { BookOpen, ChevronDown, ExternalLink, Info, Keyboard, Languages, Lock, Mic, Music, Palette, Pause, Play, Plus, Presentation, Search, Square, Timer } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { ListeningOrb } from "@/components/listening-orb";
import { SwitchTrack } from "@/components/motion";
import { SlideView } from "@/components/slide-view";
import { Kbd } from "@/components/ui";
import { PRESETS, type DisplayTheme } from "@/lib/display/theme";
import type { Slide } from "@/lib/scripture/bible";
import { usePlayback, useReducedMotion } from "./use-playback";

// The home page's "in action" panel: the Scriptures console in a browser
// window, built from the console's own pieces and laid out as it is (the
// side bar; Heard references, Preview and the Bible; the live transcript
// across the bottom), following one sermon. Words arrive in the transcript
// one by one, the newest faint until recognition settles on them; a
// reference lights up as it's recognised, its card comes into Heard
// references, the verse goes up on the preview and the Bible opens at it.
//
// The window is drawn at one size and scaled to fit, so a phone sees the
// same picture, smaller. It settles from a slight tilt as it scrolls into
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
/** The newest words stay faint until recognition settles on them. */
const UNSETTLED = 3;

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

/** One line of the transcript: settled words solid, the newest faint, the recognised part lit. */
function HeardLine({ line, count, latest, lit }: { line: Line; count: number; latest: boolean; lit: boolean }) {
  const all = words(line.text).slice(0, count);
  const end = cueEnd(line);
  const from = end - (line.cue ? words(line.cue).length : 0);
  const word = (w: string, i: number, space = true) => (
    <span key={i} className={`transition-[opacity,filter] duration-[var(--speed-lg)] ${latest && i >= all.length - UNSETTLED ? "opacity-45 blur-[0.6px]" : ""}`}>
      {w}
      {space && " "}
    </span>
  );
  const show = lit && line.cue && all.length >= end;
  return (
    <p className={`transition-opacity duration-[var(--speed-lg)] ${latest ? "" : "opacity-55"}`}>
      {show ? (
        <>
          {all.slice(0, from).map((w, i) => word(w, i))}
          <mark className="rounded bg-accent-fill/20 px-0.5 font-semibold text-accent">{all.slice(from, end).map((w, i) => word(w, from + i, from + i < end - 1))}</mark>{" "}
          {all.slice(end).map((w, i) => word(w, end + i))}
        </>
      ) : (
        all.map((w, i) => word(w, i))
      )}
      {latest && <span className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[0.15em] animate-pulse bg-ink/60" />}
    </p>
  );
}

/** A panel of the console: white card, bold title, what's on its right. */
function Panel({ title, right, className = "", children }: { title: string; right?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <section className={`flex min-h-0 flex-col card ${className}`}>
      <div className="flex h-14 shrink-0 items-center justify-between gap-3 px-5">
        <p className="truncate text-[17px] font-bold whitespace-nowrap">{title}</p>
        {right}
      </div>
      {children}
    </section>
  );
}

/** A heard reference's card, as the console draws it. */
function Card({ label, note, text, up, fresh }: { label: string; note: string; text: string; up: boolean; fresh: boolean }) {
  return (
    <div
      className={`rounded-lg bg-bg px-3.5 py-3 shadow-card transition-[box-shadow,opacity,transform] duration-[var(--speed-lg)] ${up ? "ring-2 ring-accent" : "ring-1 ring-line"} ${fresh ? "animate-[card-in_420ms_cubic-bezier(0.2,0,0,1)_both]" : ""}`}
    >
      <p className="flex items-center gap-2 text-sm font-bold">
        {label}
        <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-muted uppercase">{note}</span>
        {up && <span className="ml-auto text-[11px] font-bold text-accent">On screen</span>}
      </p>
      <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-muted">{text}</p>
    </div>
  );
}

/** Settles from a slight backward tilt as the window comes up the page; flat with reduced motion. */
function useSettle(ref: React.RefObject<HTMLElement | null>) {
  const reduced = useReducedMotion();
  const [tilt, setTilt] = useState(reduced ? 0 : 12);
  useEffect(() => {
    if (reduced) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      // Fully flat once its top is a third of the way up the screen.
      const p = Math.min(1, Math.max(0, (vh - r.top) / (vh * 0.66)));
      setTilt(12 * (1 - p));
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
  }, [ref, reduced]);
  return reduced ? 0 : tilt;
}

export function ConsoleDemo() {
  // From the beginning of the sermon; with reduced motion it rests just after the switch to the BSB.
  const { ref, t, paused, toggle, canPlay } = usePlayback(LOOP_MS, TIMING[2].actsAt + 1500, 0);
  const frame = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setScale(e.contentRect.width / WIDTH));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const tilt = useSettle(frame);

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
    <div ref={ref} className="relative overflow-hidden rounded-[4px] bg-surface-2 px-3 pt-8 pb-14 sm:px-8 sm:pt-14 sm:pb-16 lg:px-16">
      {/* A soft glow behind the window. */}
      <div aria-hidden className="pointer-events-none absolute inset-x-[10%] top-[18%] h-2/3 rounded-full bg-accent-fill/25 blur-[120px]" />
      <div ref={frame} className="relative [perspective:1800px]" style={{ height: scale ? (BODY + CHROME) * scale : undefined, aspectRatio: scale ? undefined : `${WIDTH} / ${BODY + CHROME}` }}>
        <div
          aria-label="The ReedArk Scriptures console during a sermon"
          role="img"
          className="absolute top-0 left-0 origin-top-left"
          style={{ width: WIDTH, transform: `scale(${scale || 0.0001})`, visibility: scale ? undefined : "hidden" } as CSSProperties}
        >
          <div
            className="app-light overflow-hidden rounded-[14px] bg-[#f7f7f6] text-ink shadow-[0_2px_6px_rgba(0,0,0,0.06),0_30px_80px_-20px_rgba(0,0,0,0.35)] ring-1 ring-black/10 transition-transform duration-150 ease-out"
            style={{ transform: `rotateX(${tilt}deg)`, transformOrigin: "50% 100%" }}
          >
            {/* The browser's bar: the window's dots, and where the console is. */}
            <div className="relative flex items-center border-b border-black/[0.07] bg-[#ececeb] px-4" style={{ height: CHROME }}>
              <span className="flex gap-2">
                <span className="h-3 w-3 rounded-full bg-[#ff5f57]" />
                <span className="h-3 w-3 rounded-full bg-[#febc2e]" />
                <span className="h-3 w-3 rounded-full bg-[#28c840]" />
              </span>
              <span className="absolute left-1/2 flex h-7 w-[420px] -translate-x-1/2 items-center justify-center gap-1.5 rounded-md bg-white/80 text-[13px] text-[#555] ring-1 ring-black/[0.06]">
                <Lock size={11} /> app.reedark.com/scriptures
              </span>
            </div>

            {/* The console: the side bar, then its panels. */}
            <div className="flex text-ink" style={{ height: BODY }}>
              <nav className="flex w-[84px] shrink-0 flex-col items-center py-6">
                <BrandLogo className="h-[26px]" mark />
                <span className="mt-auto mb-auto flex flex-col gap-3">
                  <span className="grid h-11 w-11 place-items-center rounded-full bg-ink text-bg shadow-card">
                    <BookOpen size={18} />
                  </span>
                  <span className="grid h-11 w-11 place-items-center rounded-full bg-bg shadow-card">
                    <Music size={18} />
                  </span>
                  <span className="grid h-11 w-11 place-items-center rounded-full bg-bg shadow-card">
                    <Presentation size={18} />
                  </span>
                </span>
                <span className="flex flex-col items-center gap-3">
                  <span className="grid h-11 w-11 place-items-center rounded-full bg-negative text-white shadow-card">
                    <Square size={14} className="fill-current" />
                  </span>
                  <span className="grid h-11 w-11 place-items-center rounded-full bg-bg shadow-card">
                    <Keyboard size={18} />
                  </span>
                  <span className="grid h-11 w-11 place-items-center rounded-full bg-surface-3 text-[13px] font-bold">GC</span>
                </span>
              </nav>

              <div className="grid min-w-0 flex-1 grid-cols-[1fr_1fr_340px] grid-rows-[1fr_196px] gap-4 py-4 pr-4">
                <Panel
                  title="Heard references"
                  right={
                    <span className="inline-flex items-center gap-1 text-[13px] font-bold text-accent">
                      <Plus size={13} /> Point
                    </span>
                  }
                >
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
                      <span className="inline-flex h-9 items-center gap-2 rounded-full bg-surface-2 pr-1.5 pl-3 text-sm font-bold">
                        Live <Kbd>L</Kbd> <SwitchTrack on tone="live" />
                      </span>
                      <Info size={17} className="text-muted" />
                    </span>
                  }
                >
                  <div className="flex flex-1 flex-col justify-center px-5">
                    <div className={`relative aspect-video w-full overflow-hidden rounded-lg shadow-pop transition-shadow ${onAir ? "ring-2 ring-negative" : ""}`}>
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
                  <div className="flex items-center justify-end gap-2.5 px-5 pb-5">
                    <ExternalLink size={18} className="mr-0.5 text-muted" />
                    <span className="inline-flex h-11 items-center gap-2 rounded-xl bg-accent-fill px-4 text-sm font-bold text-on-accent">
                      <ProjectorScreen size={17} weight="bold" /> Project
                    </span>
                    <span className="grid h-11 w-11 place-items-center rounded-xl bg-bg ring-1 ring-line">
                      <Palette size={17} />
                    </span>
                    {/* Word study: on while the Greek word is up, as in the console. */}
                    <span
                      className={`inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold ring-1 transition-colors duration-[var(--speed-lg)] ${
                        now && "word" in now ? "bg-accent-fill/15 text-accent ring-accent/30" : "bg-bg text-muted ring-line"
                      }`}
                    >
                      <Languages size={15} /> Hebrew/Greek
                    </span>
                  </div>
                </Panel>

                <Panel
                  title="Bible"
                  className="row-span-2"
                  right={
                    <span className="inline-flex h-10 items-center gap-3 rounded-full bg-surface-2 pr-3 pl-4 text-sm font-bold">
                      {translation} <ChevronDown size={15} />
                    </span>
                  }
                >
                  <div className="mx-4 flex h-11 items-center gap-2 rounded-xl bg-surface-2 px-3 text-sm text-muted ring-1 ring-line">
                    <Search size={16} /> <span className="flex-1 truncate">{now ? "Romans 8:28" : "Find a verse, e.g. John 3:16"}</span> <Kbd>/</Kbd>
                  </div>
                  {now ? (
                    <div className="mt-3 min-h-0 flex-1 space-y-1 overflow-hidden px-4 pb-4 text-[13px] leading-relaxed">
                      <p className="px-2 pb-1 text-xs font-bold text-muted">Romans 8</p>
                      {ROMANS_8[translation].map(([v, text]) => (
                        <p key={v} className={`rounded-md px-2 py-1.5 transition-colors duration-[var(--speed-lg)] ${v === 28 ? "bg-accent-fill/15 text-ink" : "text-muted"}`}>
                          <b className="mr-1 text-[11px] text-faint">{v}</b>
                          {text}
                        </p>
                      ))}
                    </div>
                  ) : (
                    <div className="mx-4 mt-4 mb-4 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-line text-center">
                      <BookOpen size={40} className="text-accent" strokeWidth={1.5} />
                      <p className="mt-3 text-sm font-bold">Search a Bible verse</p>
                    </div>
                  )}
                </Panel>

                <Panel title="Live transcript" className="col-span-2">
                  {/* Newest at the bottom; older lines rise and fade out at the top. */}
                  <div className="flex min-h-0 flex-1 flex-col justify-end gap-2 overflow-hidden px-5 pb-4 text-[15px] leading-relaxed [mask-image:linear-gradient(to_bottom,transparent,#000_35%)]">
                    {current < 0 ? (
                      <p className="text-muted">Waiting for speech.</p>
                    ) : (
                      SCRIPT.slice(0, current + 1).map((line, i) => {
                        const count = Math.max(0, Math.min(words(line.text).length, Math.floor((t - TIMING[i].start) / WORD_MS)));
                        return <HeardLine key={i} line={line} count={count} latest={i === current} lit={t >= TIMING[i].actsAt - TO_SCREEN} />;
                      })
                    )}
                  </div>
                </Panel>
              </div>
            </div>
          </div>
        </div>
      </div>

      {canPlay && (
        <button
          type="button"
          onClick={toggle}
          aria-label={paused ? "Play demo" : "Pause demo"}
          className="absolute right-3 bottom-3 grid h-9 w-9 place-items-center rounded-full bg-ink text-bg transition hover:opacity-85 sm:right-4 sm:bottom-4"
        >
          {paused ? <Play size={14} className="fill-current" /> : <Pause size={14} className="fill-current" />}
        </button>
      )}
      {/* The microphone, for screen readers: what the demo is showing. */}
      <span className="sr-only">
        <Mic size={0} /> A sermon heard live: Romans 8:28 recognised and put on screen in the KJV, then the BSB, then the Greek word for purpose.
      </span>
    </div>
  );
}
