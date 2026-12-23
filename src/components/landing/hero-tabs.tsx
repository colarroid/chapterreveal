"use client";

import { ArrowRight, BookOpen, ChevronLeft, ChevronRight, Music, Presentation, type LucideIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { SlideView } from "@/components/slide-view";
import { DEFAULT_DISPLAY, type DisplayTheme } from "@/lib/display/theme";
import type { Slide } from "@/lib/scripture/bible";
import { HeardScreen, HeroScreen } from "./live-screens";
import { useReducedMotion } from "./use-playback";

// The three things ReedArk puts on screen, one at a time, in the hero: a row
// of icons joined to a card, each up for six seconds in turn until a visitor
// picks one. Laid out after calendly.com's hero. Every card's words are on
// the page from the start, for search engines and screen readers.

const LYRICS_LOOK: DisplayTheme = { ...DEFAULT_DISPLAY.songs, background: { type: "gradient", from: "#24124f", to: "#07040f", angle: 150 } };
/** Amazing Grace (John Newton, 1779: public domain), as sung, two lines a slide. */
const LYRICS: { sung: string; slide: Slide }[] = [
  { sung: "Amazing grace how sweet the sound", lines: ["Amazing grace", "How sweet the sound"] },
  { sung: "I once was lost but now am found", lines: ["I once was lost", "But now am found"] },
].map(({ sung, lines }) => ({ sung, slide: { kind: "song", label: sung, lines: lines.map((text) => ({ verse: 0, text })), translation: "" } }));
const LYRIC_MS = 2900;

/** The words go up as they're sung, then the next lines. */
function LyricsScreen() {
  const reduced = useReducedMotion();
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (reduced) return;
    const t = setTimeout(() => setAt(1), LYRIC_MS);
    return () => clearTimeout(t);
  }, [reduced]);
  const { sung, slide } = LYRICS[at];
  return (
    <HeardScreen label="The church sings Amazing Grace, and each line goes up on the screen" screen={<SlideView slide={slide} theme={LYRICS_LOOK} light />}>
      <span key={sung} className="hero-sung rounded bg-[#1ed760]/20 px-1 py-0.5 font-medium text-[#5df08e]">
        {sung}
      </span>
    </HeardScreen>
  );
}

const SLIDES = [
  { src: "/landing/hero/slide-1.webp", alt: "A prayer point" },
  { src: "/landing/hero/slide-2.webp", alt: "A confession" },
  { src: "/landing/hero/slide-3.webp", alt: "Another prayer point" },
];
const SLIDE_MS = 1950;

/** ReedArk's own templates, one after another, their thumbnails underneath. */
function SlidesScreen() {
  const reduced = useReducedMotion();
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (reduced || at >= SLIDES.length - 1) return;
    const t = setTimeout(() => setAt(at + 1), SLIDE_MS);
    return () => clearTimeout(t);
  }, [at, reduced]);
  return (
    <div role="img" aria-label="Three slides made from ReedArk's templates go up one after another" className="overflow-hidden rounded-14 bg-black ring-1 ring-line">
      <div className="relative aspect-video">
        {SLIDES.map((s, i) => (
          <Image key={s.src} src={s.src} alt="" fill sizes="(min-width: 640px) 450px, 90vw" className={`object-cover transition-opacity duration-500 ${i === at ? "opacity-100" : "opacity-0"}`} />
        ))}
      </div>
      <div className="flex min-h-[62px] items-center gap-2 border-t border-white/10 bg-[#0b1410] px-3">
        {SLIDES.map((s, i) => (
          <Image key={s.src} src={s.src} alt="" width={74} height={42} className={`h-[38px] w-auto rounded-sm transition-[box-shadow,opacity] duration-300 ${i === at ? "opacity-100 shadow-[0_0_0_2px_#1ed760]" : "opacity-55"}`} />
        ))}
        <span className="ml-auto pr-1 text-[13px] text-white/60 tabular-nums">
          {at + 1} of {SLIDES.length}
        </span>
      </div>
    </div>
  );
}

const TABS: { label: string; icon: LucideIcon; title: string; body: string; href: string; screen: () => ReactNode }[] = [
  {
    label: "Scriptures",
    icon: BookOpen,
    title: "The verse goes up as it's preached",
    body: "ReedArk hears the reference however it's said and shows it in your translation. Anything it isn't sure of waits for your click.",
    href: "/features#scripture",
    screen: () => <HeroScreen />,
  },
  {
    label: "Song Lyrics",
    icon: Music,
    title: "Lyrics that follow the singing",
    body: "It hears the line being sung and moves the words along. Take over with a click at any time.",
    href: "/features#worship",
    screen: () => <LyricsScreen />,
  },
  {
    label: "Slides",
    icon: Presentation,
    title: "Every slide, ready to show",
    body: "Bring in PowerPoint, Google Slides or PDF, or start from a template. Add videos and countdowns.",
    href: "/features#slides",
    screen: () => <SlidesScreen />,
  },
];

export function HeroTabs() {
  const reduced = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const [at, setAt] = useState(0);
  /** How many times each has come up: its screen plays from the start each time. */
  const [runs, setRuns] = useState([1, 0, 0]);
  const [chosen, setChosen] = useState(false);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.2 });
    if (box.current) io.observe(box.current);
    return () => io.disconnect();
  }, []);
  const go = (i: number) => {
    const next = (i + TABS.length) % TABS.length;
    if (next === at) return;
    setAt(next);
    setRuns((r) => r.map((n, k) => (k === next ? n + 1 : n)));
  };
  /** Picked by the visitor: it stays there. */
  const pick = (i: number) => {
    setChosen(true);
    go(i);
  };
  const onKey = (e: KeyboardEvent) => {
    const to = e.key === "ArrowRight" ? at + 1 : e.key === "ArrowLeft" ? at - 1 : e.key === "Home" ? 0 : e.key === "End" ? TABS.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    pick(to);
    tabs.current[(to + TABS.length) % TABS.length]?.focus();
  };
  const auto = !reduced && !chosen;
  const arrow = "group grid size-8 place-items-center rounded-full text-white outline-none focus-visible:ring-2 focus-visible:ring-white";

  return (
    <div ref={box}>
      <div className="flex items-center justify-center gap-2">
        <button type="button" aria-label="Previous" onClick={() => pick(at - 1)} className={arrow}>
          <ChevronLeft size={22} className="transition-transform group-hover:-translate-x-0.5" />
        </button>
        <div role="tablist" aria-label="What ReedArk shows" className="flex gap-2" onKeyDown={onKey}>
          {TABS.map(({ label, icon: Icon }, i) => {
            const on = i === at;
            return (
              <button
                key={label}
                ref={(el) => void (tabs.current[i] = el)}
                type="button"
                role="tab"
                id={`hero-tab-${i}`}
                aria-controls={`hero-panel-${i}`}
                aria-selected={on}
                aria-label={label}
                title={label}
                tabIndex={on ? 0 : -1}
                onClick={() => pick(i)}
                className="group relative grid size-12 place-items-center outline-none focus-visible:ring-2 focus-visible:ring-white sm:size-14"
              >
                {/* At rest: see-through on the panel. */}
                <span aria-hidden className={`absolute inset-0 rounded-[calc(15px*var(--smooth))] border-4 border-white/25 bg-white/15 transition-[opacity,background-color] duration-500 group-hover:bg-white/25 ${on ? "opacity-0" : ""}`} />
                {/* Up: the card's colour, joined to it by a neck, and a green tile that fills as its time runs. */}
                <span aria-hidden className={`absolute inset-0 transition-opacity duration-500 ${on ? "" : "opacity-0"}`}>
                  <span className="absolute inset-0 rounded-[calc(15px*var(--smooth))] bg-(--hero-card)" />
                  <svg viewBox="0 0 32 16" className="absolute top-[calc(100%-1px)] left-1/2 h-4 w-8 -translate-x-1/2 fill-(--hero-card)" preserveAspectRatio="none">
                    <path d="M4 0C9 1 11 4 11 8C11 13 7 15 0 15V16H32V15C25 15 21 13 21 8C21 4 23 1 28 0Z" />
                  </svg>
                  <span className="absolute inset-1 overflow-hidden rounded-[calc(11.5px*var(--smooth))] bg-[#1ed760]">
                    {on && auto && (
                      <span key={runs[i]} className="hero-tab-time absolute inset-0 origin-left bg-[#8ff0b0]" style={{ animationPlayState: inView ? "running" : "paused" }} onAnimationEnd={() => go(at + 1)} />
                    )}
                  </span>
                </span>
                <Icon size={24} strokeWidth={2} className={`relative transition-colors duration-500 ${on ? "text-[#06200f]" : "text-white"}`} />
              </button>
            );
          })}
        </div>
        <button type="button" aria-label="Next" onClick={() => pick(at + 1)} className={arrow}>
          <ChevronRight size={22} className="transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>

      {/* The card: all three in one place, so its height never changes. */}
      <div className="relative mx-auto mt-3.5 grid max-w-[920px] rounded-[calc(31px*var(--smooth))] bg-(--hero-card) text-ink shadow-[0_40px_60px_-10px_rgb(3_20_10/0.28)]">
        {TABS.map(({ label, icon: Icon, title, body, href, screen }, i) => {
          const on = i === at;
          return (
            <div
              key={label}
              role="tabpanel"
              id={`hero-panel-${i}`}
              aria-labelledby={`hero-tab-${i}`}
              inert={!on}
              className={`grid content-start items-center gap-6 p-6 transition-opacity duration-[600ms] ease-[cubic-bezier(0.5,0,0.5,1)] [grid-area:1/1] motion-reduce:duration-0 sm:p-10 lg:content-center lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-14 lg:p-12 ${on ? "" : "pointer-events-none opacity-0"}`}
            >
              <div className="lg:self-center">
                <p className="flex items-center gap-2 text-[15px] font-medium">
                  <span aria-hidden className="grid size-6 place-items-center rounded-md bg-[#1ed760] text-[#06200f]">
                    <Icon size={14} strokeWidth={2.25} />
                  </span>
                  {label}
                </p>
                <h2 className="mt-4 font-serif text-[27px] leading-[1.1] font-[440] tracking-[-0.01em] text-balance sm:text-[36px]">{title}</h2>
                <p className="mt-4 text-[15px] leading-[1.45] text-muted sm:text-[16px]">{body}</p>
                <Link href={href} className="group mt-6 inline-flex items-center gap-2 border-b border-ink pb-2 text-[15px] font-medium transition-colors hover:border-accent hover:text-accent">
                  Learn more <span className="sr-only">about {label}</span>
                  <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>
              {/* Its screen, from the first time it comes up. */}
              <div className="min-w-0">{runs[i] > 0 ? <div key={runs[i]}>{screen()}</div> : <div className="aspect-[448/314] rounded-14 bg-black" />}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
