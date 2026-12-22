"use client";

import { AudioLines, Radio } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { SlideView } from "@/components/slide-view";
import { preloadSermonTitle } from "@/components/sermon-title-view";
import { PRESETS, type DisplayTheme } from "@/lib/display/theme";
import type { Slide } from "@/lib/scripture/bible";
import { useReducedMotion } from "./use-playback";

// ReedArk's screens on the home page, drawn by the same component as the
// projector and the livestream (slide-view.tsx), so what a visitor sees is
// what a church gets: a verse going up as it's said, beside the headline, and
// a sermon point on the main screen and as a livestream subtitle.
// The verse is the KJV (public domain).

const CLASSIC = PRESETS.find((p) => p.id === "classic")!.theme;
/** The church's look for scripture: black, the words in Geist. */
const SCRIPTURE: DisplayTheme = { ...CLASSIC, font: "sans", shadow: false };

const VERSE: Slide = {
  label: "John 3:16",
  lines: [{ verse: 16, text: "For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life." }],
  translation: "KJV",
};
/** A sermon's three points, and how long each stays up. */
const POINTS: Slide[] = ["Faith hears before it speaks", "Faith speaks before it sees", "Faith stands until it sees"].map((text, i) => ({
  kind: "text",
  point: true,
  label: `Point ${i + 1}`,
  heading: `Point ${i + 1}`,
  lines: [{ verse: 0, text }],
  translation: "",
}));
const POINT_MS = 10_000;

/** Whether the element is on screen now, and whether it ever has been. */
function useSeen<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [state, setState] = useState({ seen: false, inView: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setState((s) => ({ seen: s.seen || e.isIntersecting, inView: e.isIntersecting })), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return { ref, ...state };
}

const CUE = "John chapter three verse sixteen".split(" ");
/** Before the reference starts; a word, as preached; and from the reference being heard to the screen. */
const START_MS = 350;
const WORD_MS = 170;
const TO_SCREEN_MS = 300;

/** Beside the headline: the preacher's words arrive, the reference lights up, and the verse goes up on the screen. Once. */
export function HeroScreen() {
  const reduced = useReducedMotion();
  const [at, setAt] = useState(0);
  const upAt = START_MS + CUE.length * WORD_MS + TO_SCREEN_MS;
  const shown = reduced || at >= upAt;
  useEffect(() => {
    if (shown) return;
    // By the clock, not by counting steps: a slow computer skips ahead rather than leave the screen empty.
    const start = performance.now();
    const t = setInterval(() => setAt(performance.now() - start), 60);
    return () => clearInterval(t);
  }, [shown]);
  const words = shown ? CUE.length : Math.max(0, Math.floor((at - START_MS) / WORD_MS));
  const known = words >= CUE.length;
  return (
    <div role="img" aria-label="The preacher says “Open your Bibles to John chapter three verse sixteen”, and John 3:16 goes up on the screen" className="overflow-hidden rounded-[14px] bg-black shadow-[0_40px_120px_-20px_rgba(0,0,0,0.9)] ring-1 ring-white/15">
      <div className="relative aspect-video">
        <SlideView slide={shown ? VERSE : null} visible={shown} theme={SCRIPTURE} />
      </div>
      <div className="flex min-h-[62px] items-center gap-3 border-t border-white/10 bg-[#0b1410] px-4 py-3 text-[14px] leading-snug text-white/75 sm:px-5 sm:text-[15px]">
        <AudioLines size={18} className="shrink-0 text-[#1ed760]" />
        <p>
          Open your Bibles to{" "}
          <span className={`rounded px-1 py-0.5 transition-colors duration-300 ${known ? "bg-[#1ed760]/20 font-medium text-[#5df08e]" : ""}`}>
            {CUE.map((w, i) => (
              <span key={w} className={`transition-opacity duration-200 ${i < words ? "opacity-100" : "opacity-0"}`}>
                {i ? " " : ""}
                {w}
              </span>
            ))}
          </span>
        </p>
      </div>
    </div>
  );
}

const TAG = "inline-flex h-5 items-center gap-1.5 border-[0.5px] border-[#7d8a80] px-1.5 text-[12px] leading-none font-medium";

/**
 * A flat, square card, its two tags and words at the top, the screen below
 * in a soft rounded rim: after the pair of cards on zaro.ai. The rim, the
 * corners and the tiles are sized by the card (cqw), so they keep their
 * proportions on a phone.
 */
function ScreenCard({ tag, status, title, note, tone, tiles, children }: { tag: ReactNode; status: string; title: string; note: string; tone: "plain" | "green"; tiles?: ReactNode[]; children: ReactNode }) {
  return (
    <figure className={`flex min-w-0 flex-col justify-between gap-5 overflow-clip p-5 text-[#101a14] sm:p-6 ${tone === "green" ? "bg-[#bfeecf]" : "bg-[#e8ebe5]"}`}>
      <figcaption>
        <div className="flex items-center gap-1.5 text-[#3d4a41]">
          <span className={`${TAG} rounded-full`}>{tag}</span>
          <span className={`${TAG} rounded-[2px]`}>
            <span aria-hidden className="size-2 rounded-full bg-[#17a84b]" />
            {status}
          </span>
        </div>
        <h3 className="mt-6 text-[22px] leading-[1.21] font-medium text-balance sm:text-2xl">{title}</h3>
        <p className="mt-1.5 max-w-[30rem] text-[14.5px] leading-[1.55] text-[#46534a]">{note}</p>
      </figcaption>
      <div className="[container-type:inline-size]">
        <div className="relative pt-[5.2cqw] pb-[2cqw] sm:px-[2.6cqw]">
          <div className="rounded-[7cqw] bg-white/40 p-[2.2cqw]">
            <div className="relative aspect-video overflow-hidden rounded-[4.8cqw] bg-black">{children}</div>
          </div>
          {tiles?.map((tile, i) => (
            <span
              key={i}
              aria-hidden
              className={`absolute grid size-[12.5cqw] place-items-center rounded-[2.9cqw] bg-white shadow-[0_0.5cqw_0.6cqw_rgb(0_0_0/0.09),0_2cqw_1.6cqw_rgb(0_0_0/0.05)] ${i ? "top-[12.5cqw] right-0" : "top-[1.6cqw] right-[14.5cqw]"}`}
            >
              {tile}
            </span>
          ))}
        </div>
      </div>
    </figure>
  );
}

/** A sermon's points, one after another: on the main screen, typed in as the church sees them, and the same one as a subtitle over the livestream's camera. */
export function PointScreens() {
  const { ref, seen, inView } = useSeen<HTMLDivElement>();
  const reduced = useReducedMotion();
  const [at, setAt] = useState(0);
  const point = POINTS[at];
  // The next point every ten seconds, round again after the last, only while they can be seen.
  useEffect(() => {
    if (!inView || reduced) return;
    const t = setInterval(() => setAt((n) => (n + 1) % POINTS.length), POINT_MS);
    return () => clearInterval(t);
  }, [inView, reduced]);
  // The type first, so the subtitle never changes face as it's read.
  useEffect(() => {
    void preloadSermonTitle();
  }, []);
  return (
    <div ref={ref} className="mt-12 grid gap-3 border border-white/20 p-3 sm:mt-14 lg:grid-cols-2">
      <ScreenCard tag="Projector" status="On screen" tone="plain" title="On the main screen" note="The sermon's title and each point go up in the preacher's own words. Edit one or take it off in a click.">
        {seen && <SlideView slide={point} />}
      </ScreenCard>
      <ScreenCard
        tag="vMix or OBS"
        status="Live"
        tone="green"
        title="As a subtitle on your livestream"
        note="Points get a link of their own for vMix or OBS, so the scripture can stay up in the hall."
        tiles={[
          <Image key="reedark" src="/brand/logo-icon.svg" alt="" width={64} height={64} unoptimized className="h-auto w-[6.8cqw]" />,
          <Radio key="live" strokeWidth={1.75} className="size-[6.8cqw] text-[#17a84b]" />,
        ]}
      >
        <Image src="/landing/preacher-livestream.webp" alt="" fill sizes="(min-width: 1024px) 560px, 100vw" className="object-cover" />
        {/* Darker at the foot, where the words are. */}
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 to-transparent" />
        {/* The point's label, small and in the notes' yellow, over its words, both from the same left edge. */}
        <div className={`absolute inset-x-0 bottom-[7.5%] flex justify-center [container-type:inline-size] transition-opacity duration-300 ${seen ? "opacity-100" : "opacity-0"}`} style={{ fontFamily: "var(--font-inter-face), system-ui, sans-serif" }}>
          {/* All three in one place, so the left edge stays put as they change. */}
          <div className="grid text-left [text-shadow:0_0.05em_0.35em_rgb(0_0_0/0.8)]">
            {POINTS.map((p, i) => (
              <div key={p.label} aria-hidden={i !== at} className={`[grid-area:1/1] transition-opacity duration-300 ${i === at ? "opacity-100" : "opacity-0"}`}>
                <p className="mb-[0.3em] text-[max(9px,1.9cqw)] leading-[1.2] font-bold text-[#f5b80b]">{p.label}</p>
                <p className="text-[max(13px,3.6cqw)] leading-[1.15] font-extrabold tracking-[-0.02em] text-white">{p.lines[0].text}</p>
              </div>
            ))}
          </div>
        </div>
      </ScreenCard>
    </div>
  );
}
