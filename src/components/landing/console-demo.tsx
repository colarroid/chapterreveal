"use client";

import { ChevronLeft, ChevronRight, Mic, Music, Pause, Play, Presentation, Timer, Zap } from "lucide-react";
import { SwitchTrack } from "@/components/motion";
import { SlideView } from "@/components/slide-view";
import { Chip, Kbd } from "@/components/ui";
import { PRESETS, type DisplayTheme } from "@/lib/display/theme";
import type { Slide } from "@/lib/scripture/bible";
import { usePlayback } from "./use-playback";

// The home page's "in action" panel: a slice of the real console, built from
// its own pieces, following one service from end to end. On the left the
// live transcript, written as it's heard: words arrive one by one, the
// newest faint and soft until recognition settles on them, and a reference,
// a translation asked for or a sung line lights up the moment it's
// recognised. The transcript keeps running, older lines rising out of view.
// On the right the console's "On screen" panel: the Live switch, the 16:9
// preview in its red on-air outline with the LIVE and speech-to-screen
// badges, and the stepper. The preview's backgrounds are the app's own
// animated gradients: plain CSS, nothing extra to download.
//
// All the text is public domain: the KJV, the BSB (since 2023) and John
// Newton's 1779 hymn. The Greek word's meaning is STEPBible.org's (CC BY),
// credited on the card as in the app.

type Part = "sermon" | "worship";
type Action = { verse: "KJV" | "BSB" } | { word: true } | { lyric: number };
interface Line {
  part: Part;
  text: string;
  /** What's recognised in it, and what that puts on screen. */
  cue?: string;
  action?: Action;
}

const SCRIPT: Line[] = [
  { part: "sermon", text: "So this morning, turn with me to Romans chapter eight verse twenty eight.", cue: "Romans chapter eight verse twenty eight", action: { verse: "KJV" } },
  { part: "sermon", text: "And we know that all things work together for good." },
  { part: "sermon", text: "Let's read that again in the Berean Standard Bible.", cue: "Berean Standard Bible", action: { verse: "BSB" } },
  { part: "sermon", text: "God works all things together for the good of those who love Him." },
  { part: "sermon", text: "That word together, in the Greek it's sunergeo. It's where we get synergy.", cue: "word together, in the Greek", action: { word: true } },
  { part: "sermon", text: "God is working it all together for your good. Let's stand and worship." },
  { part: "worship", text: "Amazing grace how sweet the sound that saved a wretch like me", cue: "Amazing grace how sweet the sound", action: { lyric: 0 } },
  { part: "worship", text: "I once was lost but now am found was blind but now I see", cue: "I once was lost but now am found", action: { lyric: 1 } },
];

const ROM_8_28 = {
  KJV: "And we know that all things work together for good to them that love God, to them who are the called according to his purpose.",
  BSB: "And we know that God works all things together for the good of those who love Him, who are called according to His purpose.",
};
/** "Together" in Romans 8:28, as word study puts it up (lib/scripture/words.ts). */
const TOGETHER: Slide = {
  kind: "word",
  label: "Romans 8:28",
  heading: "together",
  lines: [{ verse: 28, text: "to work together; to cause to work together" }],
  translation: "",
  copyright: "Hebrew and Greek: STEPBible.org (CC BY)",
  word: { lemma: "συνεργέω", xlit: "sunergeō", strong: "G4903", gloss: "to work with", lang: "greek" },
};
const LYRICS = ["Amazing grace, how sweet the sound\nThat saved a wretch like me", "I once was lost, but now am found\nWas blind, but now I see"];

/** Time per word: speech, then singing. */
const WORD_MS: Record<Part, number> = { sermon: 230, worship: 330 };
/** A breath between lines. */
const PAUSE_MS = 700;
/** From the words being heard to the screen. */
const TO_SCREEN = 840;
/** The newest words stay faint until recognition settles on them. */
const UNSETTLED = 3;

const words = (s: string) => s.split(" ");
/** How many words in, the cue ends. */
const cueEnd = (line: Line) => (line.cue ? words(line.text.slice(0, line.text.indexOf(line.cue) + line.cue.length)).length : 0);

// When each line starts, and when its cue acts.
const TIMING = (() => {
  let at = 600;
  return SCRIPT.map((line) => {
    const start = at;
    at += words(line.text).length * WORD_MS[line.part] + PAUSE_MS;
    return { start, actsAt: line.cue ? start + cueEnd(line) * WORD_MS[line.part] + TO_SCREEN : Infinity };
  });
})();
const LOOP_MS = TIMING.at(-1)!.start + words(SCRIPT.at(-1)!.text).length * WORD_MS.worship + 3500;

// The church's looks for scripture and for songs: black, with the faintest
// slow drift, the words in Geist (the site's own sans) at its bold weight.
const look = (id: string, from: string, to: string): DisplayTheme => ({
  ...PRESETS.find((p) => p.id === id)!.theme,
  font: "sans",
  shadow: false,
  background: { type: "gradient", from, to, angle: 135, animate: true },
});
const LOOKS: Record<Part, DisplayTheme> = {
  sermon: look("classic", "#161616", "#000000"),
  worship: look("royal", "#161616", "#000000"),
};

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
    <p className={`flex gap-2 transition-opacity duration-[var(--speed-lg)] ${latest ? "" : "opacity-60"}`}>
      <span className="mt-[0.3em] shrink-0 text-faint">{line.part === "sermon" ? <Mic size={12} /> : <Music size={12} />}</span>
      <span>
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
      </span>
    </p>
  );
}

/** A small sound meter, moving while there's sound. */
function Meter({ t, on }: { t: number; on: boolean }) {
  return (
    <span aria-hidden className="flex h-4 items-center gap-[2px]">
      {Array.from({ length: 14 }, (_, i) => {
        const h = on ? 0.25 + 0.75 * Math.abs(Math.sin(t / 140 + i * 1.7) * Math.cos(t / 410 + i * 0.6)) : 0.15;
        return <span key={i} className="w-[2px] rounded-full bg-accent-fill transition-[height] duration-100" style={{ height: `${Math.round(h * 100)}%` }} />;
      })}
    </span>
  );
}

/**
 * Lyrics as karaoke: the words already sung in the brand green, the rest in
 * white, and the word being sung filling with green from left to right, in
 * step with the singing heard in the transcript. `sung` counts words, the
 * fraction being how far into the current one.
 */
function Karaoke({ text, sung }: { text: string; sung: number }) {
  let i = 0;
  return (
    <div className="absolute inset-0 grid place-items-center px-[7%] [container-type:inline-size]">
      <p className="text-center font-sans text-[4.4cqw] leading-[1.25] font-bold">
        {text.split("\n").map((line, l) => (
          <span key={l} className="block whitespace-nowrap">
            {line.split(" ").map((w, k) => {
              const at = i++;
              const fill = Math.max(0, Math.min(1, sung - at)) * 100;
              return (
                <span key={k}>
                  <span
                    className="bg-clip-text text-transparent"
                    style={{ backgroundImage: `linear-gradient(90deg, #1ed760 ${fill}%, #ffffff ${fill}%)` }}
                  >
                    {w}
                  </span>{" "}
                </span>
              );
            })}
          </span>
        ))}
      </p>
    </div>
  );
}

export function ConsoleDemo() {
  // With reduced motion it rests just after the switch to the BSB.
  const { ref, t, paused, toggle, canPlay } = usePlayback(LOOP_MS, TIMING[2].actsAt + 1500);

  // Where the service is: the lines heard so far, and what's on screen.
  let current = 0;
  TIMING.forEach((x, i) => {
    if (t >= x.start) current = i;
  });
  const part = SCRIPT[current].part;
  let shown: Action | null = null;
  SCRIPT.forEach((line, i) => {
    if (line.action && t >= TIMING[i].actsAt) shown = line.action;
  });
  const now = shown as Action | null;
  const slide: Slide | null = !now
    ? null
    : "verse" in now
      ? { label: "Romans 8:28", lines: [{ verse: 28, text: ROM_8_28[now.verse] }], translation: now.verse }
      : "word" in now
        ? TOGETHER
        : { kind: "song", label: "Amazing Grace", lines: LYRICS[now.lyric].split("\n").map((text) => ({ verse: 0, text })), translation: "" };
  const onAir = !!slide;
  const screenPart: Part = now && "lyric" in now ? "worship" : "sermon";
  // For lyrics: how many words of the slide have been sung (the slide's words
  // are the sung line's, in order).
  const lyricLine = now && "lyric" in now ? SCRIPT.findIndex((l) => l.action && "lyric" in l.action && l.action.lyric === now.lyric) : -1;
  const sung = lyricLine >= 0 ? Math.max(0, (t - TIMING[lyricLine].start) / WORD_MS.worship) : 0;

  return (
    <div ref={ref} className="relative overflow-hidden rounded-[10px] bg-surface-2 p-3 sm:p-8 md:aspect-[1184/614] lg:p-14">
      <div className="grid h-full gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] md:gap-4">
        {/* The live transcript. */}
        <section className="flex min-h-0 flex-col card">
          <div className="flex h-12 shrink-0 items-center justify-between gap-3 px-4">
            <h3 className="truncate font-bold whitespace-nowrap">Live transcript</h3>
            <span className="flex items-center gap-2 text-xs font-bold text-muted">
              <Meter t={t} on={!paused} /> <span className="max-[380px]:hidden">Listening</span>
            </span>
          </div>
          {/* What it's listening to; it moves on with the service. */}
          <div className="mx-4 mt-[18px] inline-flex w-fit max-w-[calc(100%-2rem)] rounded-[2px] bg-surface-2 p-0.5 text-xs font-semibold sm:text-sm">
            {/* Slides are there too; this demo stays with the sermon and worship. */}
            {(["sermon", "worship", "slides"] as const).map((p) => (
              <span
                key={p}
                className={`inline-flex h-8 items-center gap-1.5 rounded-[2px] px-2 capitalize sm:px-3 transition-colors duration-[var(--speed-md)] ${
                  part === p ? "bg-bg text-ink shadow-card" : "text-muted"
                }`}
              >
                {p === "sermon" ? <Mic size={13} /> : p === "worship" ? <Music size={13} /> : <Presentation size={13} />} {p}
              </span>
            ))}
          </div>
          {/* Newest at the bottom; older lines rise and fade out at the top. */}
          <div className="mt-3 flex h-[12rem] flex-col justify-end gap-2.5 overflow-hidden px-4 pb-4 text-[15px] leading-relaxed [mask-image:linear-gradient(to_bottom,transparent,#000_30%)] md:h-auto md:flex-1">
            {SCRIPT.slice(0, current + 1).map((line, i) => {
              const count = Math.max(0, Math.min(words(line.text).length, Math.floor((t - TIMING[i].start) / WORD_MS[line.part])));
              return <HeardLine key={i} line={line} count={count} latest={i === current} lit={t >= TIMING[i].actsAt - TO_SCREEN} />;
            })}
          </div>
        </section>

        {/* On screen, as in the console. */}
        <section className="flex min-h-0 flex-col card">
          <div className="flex h-14 shrink-0 items-center gap-3 px-4">
            <h3 className="font-bold whitespace-nowrap">On screen</h3>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold whitespace-nowrap text-negative">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-negative" /> Live
            </span>
            <span className="ml-auto inline-flex h-9 items-center gap-2 rounded-full bg-surface-2 pr-2 pl-3 text-sm font-semibold max-sm:hidden">
              Live <Kbd>L</Kbd> <SwitchTrack on tone="live" />
            </span>
          </div>
          <div className="flex flex-1 flex-col justify-center px-4 pb-4">
            <div className={`relative aspect-video w-full overflow-hidden rounded-lg shadow-pop ${onAir ? "ring-2 ring-negative" : "ring-1 ring-line"}`}>
              {/* Lyrics: the background from the look, the words drawn as karaoke on top. */}
              <SlideView slide={slide && lyricLine >= 0 ? { ...slide, lines: [] } : slide} visible={onAir} theme={LOOKS[screenPart]} />
              {now && "lyric" in now && <Karaoke text={LYRICS[now.lyric]} sung={sung} />}
              {!onAir && <span className="absolute inset-0 grid place-items-center text-xs font-semibold text-white/30">Screen is clear</span>}
              {onAir && (
                <span className="absolute top-2 left-2 flex items-center gap-1.5">
                  <span className="rounded bg-negative px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-white uppercase">Live</span>
                  <span className="inline-flex h-[19px] items-center gap-1 rounded bg-black/55 px-1.5 text-[10px] font-bold text-accent-fill tabular-nums ring-1 ring-white/15 backdrop-blur-sm">
                    <Timer size={11} /> {(TO_SCREEN / 1000).toFixed(2)} s
                  </span>
                </span>
              )}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <div className="inline-flex h-10 items-center rounded-full bg-surface-2 p-0.5">
                <span className="grid h-9 w-9 place-items-center text-ink">
                  <ChevronLeft size={18} />
                </span>
                <span className={`min-w-28 px-2 text-center text-sm font-bold tabular-nums ${onAir ? "text-ink" : "text-faint"}`}>
                  {slide?.label ?? "No verse yet"}
                  {now && <span className="ml-1.5 font-semibold text-muted">{"verse" in now ? now.verse : "word" in now ? "Greek" : `${now.lyric + 1} / ${LYRICS.length}`}</span>}
                </span>
                <span className="grid h-9 w-9 place-items-center text-ink">
                  <ChevronRight size={18} />
                </span>
              </div>
              {onAir && (
                <Chip>
                  <Zap size={12} className="fill-current" /> Auto
                </Chip>
              )}
            </div>
          </div>
        </section>
      </div>

      {canPlay && (
        <button
          type="button"
          onClick={toggle}
          aria-label={paused ? "Play demo" : "Pause demo"}
          className="absolute right-4 bottom-4 grid h-9 w-9 place-items-center rounded-full bg-ink text-bg transition hover:opacity-85"
        >
          {paused ? <Play size={14} className="fill-current" /> : <Pause size={14} className="fill-current" />}
        </button>
      )}
    </div>
  );
}
