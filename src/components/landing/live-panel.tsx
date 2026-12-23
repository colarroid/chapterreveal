"use client";

import { AudioLines, ChevronLeft, ChevronRight, EyeOff, Monitor, Presentation, Timer } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { SwitchTrack } from "@/components/motion";
import { SlideView } from "@/components/slide-view";
import { Kbd } from "@/components/ui";
import type { Slide } from "@/lib/scripture/bible";
import { DEFAULT_DISPLAY, type DisplayTheme } from "@/lib/display/theme";
import { useReducedMotion } from "./use-playback";

// The hero's Scriptures and Song Lyrics cards: the console's own Preview panel
// while a service is live (scriptures/console.tsx, songs/worship.tsx), over
// the backgrounds every church starts with, and what's being heard at its
// foot. Drawn only: nothing in it can be pressed.
// The words are public domain (KJV; Amazing Grace, John Newton, 1779).

const SHARED = "https://res.cloudinary.com/dnm98oah2/video/upload";
/** A few seconds of a default background, small and silent: 0.1 to 0.2 MB, where the console's copy is 1 to 7 MB. */
const clip = (name: string, how: string) => `${SHARED}/${how},fps_24,ac_none/scriptures/backgrounds/shared/${name}.mp4`;
/** A picture of the same moment, for anyone who prefers no motion. */
const still = (name: string) => `${SHARED}/so_1,q_auto,w_960/scriptures/backgrounds/shared/${name}.jpg`;
const LIGHTS = "kp5hutfxdth3tzitfgc8";
const WAVE = "o8mstaj9umuv7dekq9vx";
export const LYRICS_CLIP = clip(WAVE, "so_0,du_8,q_45,w_560");

/** A church's starting look over a moving background, a still one, or (before it's needed) none. */
function looks(theme: DisplayTheme, name: string, url: string) {
  return {
    moving: { ...theme, background: { type: "video", url } } as DisplayTheme,
    still: { ...theme, background: { type: "image", url: still(name) } } as DisplayTheme,
    none: { ...theme, background: { type: "color", color: "#000000" } } as DisplayTheme,
  };
}
const SCRIPTURE = looks(DEFAULT_DISPLAY.scripture, LIGHTS, clip(LIGHTS, "so_0,du_12,q_auto:low,w_640"));
const SONGS = looks(DEFAULT_DISPLAY.songs, WAVE, LYRICS_CLIP);

/** Milliseconds since it began playing, until `end`. By the clock, so a slow computer skips ahead rather than fall behind. */
function useClock(play: boolean, end: number) {
  const reduced = useReducedMotion();
  const [at, setAt] = useState(0);
  const done = at >= end;
  useEffect(() => {
    if (!play || reduced || done) return;
    const start = performance.now();
    const t = setInterval(() => setAt(performance.now() - start), 60);
    return () => clearInterval(t);
  }, [play, reduced, done]);
  return { at, reduced };
}

function Panel({ label, slide, theme, light, live, time, step, children }: { label: string; slide: Slide | null; theme: DisplayTheme; light?: boolean; live?: boolean; time?: string; step: string; children: ReactNode }) {
  return (
    <div role="img" aria-label={label} className="demo-console console @container overflow-hidden rounded-14 bg-bg text-ink ring-1 ring-line-strong">
      <div className="flex h-12 items-center gap-2.5 px-3">
        <span className="console-action inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-surface-2 px-2.5">
          <EyeOff size={13} /> <span className="hidden @[380px]:inline">Hide content</span> <Kbd>Esc</Kbd>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold whitespace-nowrap text-muted tabular-nums">
          <Monitor size={13} /> 2 <span className="text-accent">· 0.04 s</span>
        </span>
        <span className="ml-auto inline-flex h-7 items-center gap-1.5 rounded-full bg-surface-2 pr-1.5 pl-2.5 font-mono text-[11px] font-medium tracking-[0.06em] uppercase">
          Live <Kbd>L</Kbd> <SwitchTrack on tone="live" small />
        </span>
      </div>
      <div className="px-3">
        <div className={`corners-plain relative aspect-video w-full overflow-hidden rounded-lg bg-black ring-1 transition-shadow ${slide ? "ring-negative" : "ring-line"}`}>
          <SlideView slide={slide} visible={!!slide} theme={theme} light={light} />
          {slide && live && (
            <span className="absolute top-2 left-2 flex items-center gap-1.5">
              <span className="rounded bg-negative px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-white uppercase">Live</span>
              {time && (
                <span className="inline-flex h-[19px] items-center gap-1 rounded bg-black/55 px-1.5 text-[10px] font-bold text-[#1ed760] tabular-nums ring-1 ring-white/15">
                  <Timer size={11} /> {time}
                </span>
              )}
            </span>
          )}
        </div>
      </div>
      <div className="flex h-14 items-center px-3">
        <span className={`inline-flex h-9 items-center rounded-full bg-surface-2 px-1.5 transition-opacity duration-300 ${slide ? "" : "opacity-0"}`}>
          <ChevronLeft size={17} />
          <span className="min-w-[84px] text-center text-[13px] font-bold tabular-nums">{step}</span>
          <ChevronRight size={17} />
        </span>
        <span className="label-caps ml-auto inline-flex h-9 items-center gap-2 bg-accent-fill px-3.5 text-on-accent">
          <Presentation size={15} /> Project
        </span>
      </div>
      <div className="flex h-11 items-center gap-2.5 border-t border-line bg-surface px-3 text-[13px] text-muted @[380px]:text-[14px]">
        <AudioLines size={16} className="shrink-0 text-accent" />
        <p className="truncate">{children}</p>
      </div>
    </div>
  );
}

/** Words arriving one by one; what ReedArk caught in them lights up once it's all been said. */
function Heard({ before, words, count }: { before: string; words: string[]; count: number }) {
  return (
    <>
      {/* No room for it on a phone: just what was caught. */}
      <span className="hidden @[380px]:inline">{before} </span>
      <span className={`rounded px-1 py-0.5 transition-colors duration-300 ${count >= words.length ? "bg-accent-fill/20 font-medium text-accent" : ""}`}>
        {words.map((w, i) => (
          <span key={w} className={`transition-opacity duration-200 ${i < count ? "opacity-100" : "opacity-0"}`}>
            {i ? " " : ""}
            {w}
          </span>
        ))}
      </span>
    </>
  );
}

const VERSE: Slide = {
  label: "John 3:16",
  lines: [{ verse: 16, text: "For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life." }],
  translation: "KJV",
};
const POINT: Slide = { kind: "text", point: true, label: "Point 1", heading: "Point 1", lines: [{ verse: 0, text: "Faith hears before it speaks" }], translation: "" };
const REFERENCE = "John chapter three verse sixteen".split(" ");
const SAID = "faith hears before it speaks".split(" ");
/** Before each starts being said; a word, as preached; and from the last word to the screen. */
const REFERENCE_AT = 400;
const POINT_AT = 5200;
const WORD_MS = 170;
const TO_SCREEN = 300;
const VERSE_UP = REFERENCE_AT + REFERENCE.length * WORD_MS + TO_SCREEN;
const POINT_UP = POINT_AT + SAID.length * WORD_MS + TO_SCREEN;
/** How long each card stays: until its last words have been read. */
export const SCRIPTURES_MS = 11_000;
export const LYRICS_MS = 7_500;

/** The preacher gives a reference and the verse goes up; then makes a point, and the point goes up. */
export function ScripturesPanel({ play }: { play: boolean }) {
  const { at, reduced } = useClock(play, POINT_UP);
  const slide = reduced ? VERSE : at >= POINT_UP ? POINT : at >= VERSE_UP ? VERSE : null;
  const said = (from: number, words: string[]) => (reduced ? words.length : Math.max(0, Math.min(words.length, Math.floor((at - from) / WORD_MS))));
  return (
    <Panel
      label="The console's live preview. The preacher says “Open your Bibles to John chapter three verse sixteen” and John 3:16 goes up on the screen; then “Faith hears before it speaks”, and it goes up as point 1"
      slide={slide}
      theme={!play ? SCRIPTURE.none : reduced ? SCRIPTURE.still : SCRIPTURE.moving}
      live
      time={slide === VERSE ? `${(TO_SCREEN / 1000).toFixed(2)} s` : undefined}
      step={slide === POINT ? "Point 1" : "John 3:16"}
    >
      {at < POINT_AT ? <Heard key="verse" before="Open your Bibles to" words={REFERENCE} count={said(REFERENCE_AT, REFERENCE)} /> : <Heard key="point" before="Number one:" words={SAID} count={said(POINT_AT, SAID)} />}
    </Panel>
  );
}

const SONG = [
  ["Amazing grace", "How sweet the sound"],
  ["I once was lost", "But now am found"],
].map((lines) => ({ sung: lines.join(" ").toLowerCase().replace(/^a|^i\b/, (c) => c.toUpperCase()).split(" "), slide: { kind: "song", label: "Amazing Grace", lines: lines.map((text) => ({ verse: 0, text })), translation: "" } as Slide }));
const LINE_MS = 3400;

/** The church sings, and each pair of lines goes up. */
export function LyricsPanel({ play }: { play: boolean }) {
  const { at, reduced } = useClock(play, LINE_MS + 3000);
  const n = !reduced && at >= LINE_MS ? 1 : 0;
  const { sung, slide } = SONG[n];
  const count = reduced ? sung.length : Math.max(0, Math.floor((at - n * LINE_MS - 150) / 260));
  return (
    <Panel
      label="The console's live preview. The church sings Amazing Grace, and each line goes up on the screen"
      slide={play ? slide : null}
      theme={!play ? SONGS.none : reduced ? SONGS.still : SONGS.moving}
      light
      step={`${n + 1} / 2`}
    >
      <Heard key={n} before="Singing" words={sung} count={count} />
    </Panel>
  );
}
