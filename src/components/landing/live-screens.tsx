"use client";

import { AudioLines } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { SlideView } from "@/components/slide-view";
import { preloadSermonTitle } from "@/components/sermon-title-view";
import { DEFAULT_LOWER_SONGS, PRESETS, type DisplayTheme } from "@/lib/display/theme";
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
const SUBTITLE: DisplayTheme = { ...CLASSIC, lower: DEFAULT_LOWER_SONGS };

const VERSE: Slide = {
  label: "John 3:16",
  lines: [{ verse: 16, text: "For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life." }],
  translation: "KJV",
};
const POINT: Slide = { kind: "text", point: true, label: "Point 2", heading: "Point 2", lines: [{ verse: 0, text: "Faith speaks before it sees" }], translation: "" };

/** True from the first time the element is on screen. */
function useSeen<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        setSeen(true);
        io.disconnect();
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return { ref, seen };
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

function Frame({ label, note, children }: { label: string; note: string; children: ReactNode }) {
  return (
    <figure className="min-w-0">
      <div className="relative aspect-video overflow-hidden rounded-[8px] bg-black ring-1 ring-white/12">{children}</div>
      <figcaption className="mt-4">
        <p className="text-[16px] font-medium">{label}</p>
        <p className="mt-1 text-[14.5px] leading-snug font-light text-white/60">{note}</p>
      </figcaption>
    </figure>
  );
}

/** The same sermon point on the main screen, typed in as the church sees it, and as a subtitle over the livestream's camera. */
export function PointScreens() {
  const { ref, seen } = useSeen<HTMLDivElement>();
  // The type first, so the subtitle never changes face as it's read.
  useEffect(() => {
    void preloadSermonTitle();
  }, []);
  return (
    <div ref={ref} className="mt-12 grid gap-8 sm:mt-14 md:grid-cols-2 md:gap-5">
      <Frame label="On the main screen" note="The sermon's title and each point go up in the preacher's own words. Edit one or take it off in a click.">
        {seen && <SlideView slide={POINT} />}
      </Frame>
      <Frame label="As a subtitle on your livestream" note="Points get a link of their own for vMix or OBS, so the scripture can stay up in the hall.">
        <Image src="/landing/media-desk-live-event.jpg" alt="" fill sizes="(min-width: 768px) 600px, 100vw" className="object-cover" />
        {/* Keyed over the camera: the output's own words, with nothing behind them. */}
        <div className="absolute inset-0">
          <SlideView slide={seen ? POINT : null} visible={seen} layout="lower" theme={SUBTITLE} chroma="transparent" />
        </div>
      </Frame>
    </div>
  );
}
