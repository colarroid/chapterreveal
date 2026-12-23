"use client";

import { ArrowRight, BookOpen, ChevronLeft, ChevronRight, Music, Presentation, type LucideIcon } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { HoverLink } from "./hover-link";
import { LYRICS_CLIP, LYRICS_MS, LyricsPanel, SCRIPTURES_MS, ScripturesPanel } from "./live-panel";
import { useReducedMotion } from "./use-playback";

// The three things ReedArk puts on screen, one at a time, in the hero: a row
// of icons over a card, each up for a few seconds in turn until a visitor
// picks one. Laid out after calendly.com's hero. Every card's words are on
// the page from the start, for search engines and screen readers.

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
    <div role="img" aria-label="Three slides made from ReedArk's templates go up one after another" className="smooth-cut bg-line p-px [--cut:14px]">
      <div className="smooth-cut overflow-hidden bg-black [--cut:13px]">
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
    </div>
  );
}

const TABS: { label: string; icon: LucideIcon; title: string; body: string; href: string; ms: number; screen: (play: boolean) => ReactNode }[] = [
  {
    label: "Scriptures",
    icon: BookOpen,
    title: "Verses and points go up as they're preached",
    body: "ReedArk hears the reference however it's said, and the sermon's points too. Anything it isn't sure of waits for your click.",
    href: "/features#scripture",
    ms: SCRIPTURES_MS,
    screen: (play) => <ScripturesPanel play={play} />,
  },
  {
    label: "Song Lyrics",
    icon: Music,
    title: "Lyrics that follow the singing",
    body: "It hears the line being sung and moves the words along. Take over with a click at any time.",
    href: "/features#worship",
    ms: LYRICS_MS,
    screen: (play) => <LyricsPanel play={play} />,
  },
  {
    label: "Slides",
    icon: Presentation,
    title: "Every slide, ready to show",
    body: "Bring in PowerPoint, Google Slides or PDF, or start from a template. Add videos and countdowns.",
    href: "/features#slides",
    ms: 6000,
    screen: (play) => (play ? <SlidesScreen /> : <div className="smooth-cut aspect-[448/314] bg-black [--cut:14px]" />),
  },
];

/** Whether the opening screen (intro.tsx) has gone: nothing plays behind it. */
const watchIntro = (changed: () => void) => {
  const mo = new MutationObserver(changed);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-intro"] });
  return () => mo.disconnect();
};

export function HeroTabs() {
  const ready = useSyncExternalStore(watchIntro, () => document.documentElement.dataset.intro !== "hold", () => false);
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
      {/* The lyrics' background, fetched while the first card is being watched, so it's there when its turn comes. */}
      {auto && ready && inView && at === 0 && <link rel="prefetch" as="video" href={LYRICS_CLIP} />}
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
                <span aria-hidden className={`absolute inset-0 transition-opacity duration-500 ${on ? "opacity-0" : ""}`}>
                  <span className="smooth-ring absolute inset-0 [--cut:15px] [--edge:rgb(255_255_255/0.36)] [--ring:4px]" />
                  <span className="smooth-cut absolute inset-1 bg-white/15 transition-colors duration-500 [--cut:11px] group-hover:bg-white/25" />
                </span>
                {/* Up: ringed in white, on a dark page too, and a green tile that fills as its time runs. */}
                <span aria-hidden className={`absolute inset-0 transition-opacity duration-500 ${on ? "" : "opacity-0"}`}>
                  <span className="smooth-cut absolute inset-0 bg-white [--cut:15px]" />
                  <span className="smooth-cut absolute inset-1 overflow-hidden bg-[#1ed760] [--cut:11px]">
                    {on && auto && (
                      <span key={runs[i]} className="hero-tab-time absolute inset-0 origin-left bg-[#8ff0b0]" style={{ "--time": `${TABS[i].ms}ms`, animationPlayState: inView && ready ? "running" : "paused" } as CSSProperties} onAnimationEnd={() => go(at + 1)} />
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
      <div className="relative isolate mx-auto mt-4 grid max-w-[960px] text-ink [--cut:31px]">
        {/* A little in from the edge, so none of it shows inside a corner. */}
        <span aria-hidden className="absolute inset-1 -z-10 rounded-[calc(28px*var(--smooth))] shadow-[0_40px_60px_-6px_rgb(3_20_10/0.28)]" />
        <span aria-hidden className="smooth-cut absolute inset-0 -z-10 bg-(--hero-card)" />
        {TABS.map(({ label, icon: Icon, title, body, href, screen }, i) => {
          const on = i === at;
          return (
            <div
              key={label}
              role="tabpanel"
              id={`hero-panel-${i}`}
              aria-labelledby={`hero-tab-${i}`}
              inert={!on}
              className={`grid content-start items-center gap-6 p-6 transition-opacity duration-[600ms] ease-[cubic-bezier(0.5,0,0.5,1)] [grid-area:1/1] motion-reduce:duration-0 sm:p-10 lg:content-center lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-12 lg:p-12 ${on ? "" : "pointer-events-none opacity-0"}`}
            >
              <div className="lg:self-center">
                <p className="flex items-center gap-2 text-[15px] font-medium">
                  <span aria-hidden className="smooth-cut grid size-6 place-items-center bg-[#1ed760] [--cut:6px] text-[#06200f]">
                    <Icon size={14} strokeWidth={2.25} />
                  </span>
                  {label}
                </p>
                <h2 className="mt-4 font-serif text-[27px] leading-[1.1] font-[440] tracking-[-0.01em] text-balance sm:text-[36px]">{title}</h2>
                <p className="mt-4 text-[15px] leading-[1.45] text-muted sm:text-[16px]">{body}</p>
                <HoverLink href={href} className="group mt-6 inline-flex items-center gap-2 border-b border-ink pb-2 text-[15px] font-medium transition-colors hover:border-accent hover:text-accent">
                  Learn more <span className="sr-only">about {label}</span>
                  <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
                </HoverLink>
              </div>
              {/* Its screen, from the first time it comes up. */}
              <div className="min-w-0" key={runs[i]}>
                {screen(ready && runs[i] > 0)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
