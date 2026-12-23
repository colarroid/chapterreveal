"use client";

import { useEffect, useRef, useState } from "react";
import { ListeningOrb } from "@/components/listening-orb";
import { SlideView } from "@/components/slide-view";
import type { Slide } from "@/lib/scripture/bible";
import { DEFAULT_DISPLAY, type DisplayTheme } from "@/lib/display/theme";
import { useReducedMotion } from "./use-playback";

// The hero's Scriptures and Song Lyrics cards: the screen as the console's
// preview shows it live, over the backgrounds every church starts with, and
// the console's listening orb in the corner, swelling while someone is heard.
// The verse is the KJV; the song is shown with permission from TRIBL Records.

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

/** What the orb hears: a strong voice, or a room between words. */
const VOICE = { rms: 0.5, peak: 0.8 };
const QUIET = { rms: 0.02, peak: 0.05 };

function Preview({ label, slide, theme, light, heard }: { label: string; slide: Slide | null; theme: DisplayTheme; light?: boolean; heard: boolean }) {
  const level = useRef(QUIET);
  useEffect(() => {
    level.current = heard ? VOICE : QUIET;
  }, [heard]);
  return (
    <div role="img" aria-label={label} className="relative">
      <div className={`relative aspect-video overflow-hidden rounded-14 bg-black ring-1 transition-shadow duration-300 ${slide ? "ring-negative" : "ring-line-strong"}`}>
        <div className="corners-plain absolute inset-0">
          <SlideView slide={slide} visible={!!slide} theme={theme} light={light} />
        </div>
        <span className={`absolute top-3 left-3 rounded bg-negative px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-white uppercase transition-opacity duration-300 ${slide ? "" : "opacity-0"}`}>Live</span>
      </div>
      {/* On the corner, half off the screen, clear of the words. */}
      <span className="absolute -right-2.5 -bottom-4 size-14 rounded-full bg-(--hero-card) shadow-[0_6px_18px_rgb(0_0_0/0.22)] ring-1 ring-line sm:-right-5 sm:-bottom-6 sm:size-[84px]">
        <span className="absolute top-1/2 left-1/2 grid -translate-x-1/2 -translate-y-1/2 scale-[0.68] place-items-center sm:scale-100 [&_canvas]:text-accent">
          <ListeningOrb levelRef={level} size={66} label="" />
        </span>
      </span>
    </div>
  );
}

const VERSE: Slide = {
  label: "John 3:16",
  lines: [{ verse: 16, text: "For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life." }],
  translation: "KJV",
};
const POINT: Slide = { kind: "text", point: true, label: "Point 1", heading: "Point 1", lines: [{ verse: 0, text: "Faith hears before it speaks" }], translation: "" };
/** The reference is said, and the verse goes up; then the point is, and it goes up. */
const VERSE_UP = 1300;
const POINT_SAID = 4700;
const POINT_UP = 5900;
/** How long each card stays: until its last words have been read. */
export const SCRIPTURES_MS = 10_500;
export const LYRICS_MS = 8_400;

/** The preacher gives a reference and the verse goes up; then makes a point, and the point goes up. */
export function ScripturesPanel({ play }: { play: boolean }) {
  const { at, reduced } = useClock(play, POINT_UP);
  const slide = reduced ? VERSE : at >= POINT_UP ? POINT : at >= VERSE_UP ? VERSE : null;
  return (
    <Preview
      label="The live preview. The preacher says “Open your Bibles to John chapter three verse sixteen” and John 3:16 goes up on the screen; then “Faith hears before it speaks”, and it goes up as point 1"
      slide={slide}
      theme={!play ? SCRIPTURE.none : reduced ? SCRIPTURE.still : SCRIPTURE.moving}
      heard={play && (at < VERSE_UP || (at >= POINT_SAID && at < POINT_UP))}
    />
  );
}

const SONG = [
  ["Omemma", "Always on time"],
  ["You can't do no wrong", "Omemma"],
  ["Leave the ninety-nine", "Always for the one"],
].map((lines): Slide => ({ kind: "song", label: "Omemma", lines: lines.map((text) => ({ verse: 0, text })), translation: "" }));
const LINE_MS = 2700;

/** The church sings, and each pair of lines goes up. */
export function LyricsPanel({ play }: { play: boolean }) {
  const { at, reduced } = useClock(play, LINE_MS * SONG.length);
  return (
    <Preview
      label="The live preview. The church sings, and each line goes up on the screen"
      slide={play ? SONG[reduced ? 0 : Math.min(SONG.length - 1, Math.floor(at / LINE_MS))] : null}
      theme={!play ? SONGS.none : reduced ? SONGS.still : SONGS.moving}
      light
      heard={play}
    />
  );
}
