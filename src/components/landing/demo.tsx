"use client";

import { Pause, Play } from "lucide-react";
import type { ReactNode } from "react";
import { SlideView } from "@/components/slide-view";
import { PRESETS, type DisplayTheme } from "@/lib/display/theme";
import type { Slide } from "@/lib/scripture/bible";
import { usePlayback } from "./use-playback";

// The landing page's demos, each a small loop built from the app's own
// pieces (the same renderer the projector uses). The hymn is "Amazing
// Grace" (John Newton, 1779) and the verse is Romans 8:28 in the KJV and the
// Berean Standard Bible (public domain), so the public site never shows
// anyone's copyrighted words.

const KJV = "And we know that all things work together for good to them that love God, to them who are the called according to his purpose.";
const BSB = "And we know that God works all things together for the good of those who love Him, who are called according to His purpose.";

const verse = (text: string, translation: string): Slide => ({ label: "Romans 8:28", lines: [{ verse: 28, text }], translation });
const lyric = (text: string): Slide => ({ kind: "song", label: "Amazing Grace", lines: text.split("\n").map((t) => ({ verse: 0, text: t })), translation: "" });
const theme = (id: string): DisplayTheme => PRESETS.find((p) => p.id === id)!.theme;

const AMAZING_GRACE = ["Amazing grace, how sweet the sound\nThat saved a wretch like me", "I once was lost, but now am found\nWas blind, but now I see"];

/** A thin frame: a title bar with a live dot, then the demo. Pauses on request, and parks on its finished state for people who asked for less motion. */
function Frame({ label, loopMs, stillAt, children }: { label: string; loopMs: number; stillAt: number; children: (t: number) => ReactNode }) {
  const { ref, t, paused, toggle, canPlay } = usePlayback(loopMs, stillAt);
  return (
    <div ref={ref} className="overflow-hidden rounded-2xl bg-bg ring-1 ring-line">
      <div className="flex h-11 items-center gap-2.5 border-b border-line px-4">
        <span className="h-2 w-2 rounded-full bg-negative" aria-hidden />
        <p className="text-[13px] font-semibold text-muted">{label}</p>
        {canPlay && (
          <button type="button" onClick={toggle} aria-label={paused ? "Play demo" : "Pause demo"} className="ml-auto grid h-7 w-7 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-ink">
            {paused ? <Play size={13} className="fill-current" /> : <Pause size={13} className="fill-current" />}
          </button>
        )}
      </div>
      <div className="p-4 sm:p-5">{children(t)}</div>
    </div>
  );
}

function Screen({ slide, visible, look }: { slide: Slide | null; visible: boolean; look?: DisplayTheme }) {
  return (
    <div className="overflow-hidden rounded-lg bg-black ring-1 ring-black/60">
      <div className="aspect-video">
        <SlideView slide={slide} visible={visible} theme={look} />
      </div>
    </div>
  );
}

const Caret = () => <span className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[0.15em] animate-pulse bg-ink/50" aria-hidden />;

// ---------------------------------------------------------------------------
// The hero: a reference heard, the verse on screen.

const SPOKEN = "So this morning, turn with me to Romans chapter eight verse twenty eight. And we know that all things";
const REF = "Romans chapter eight verse twenty eight";
const REF_START = SPOKEN.indexOf(REF);
const REF_END = REF_START + REF.length;
const TYPE_FROM = 500;
const PER_CHAR = 42;
const HEARD_AT = TYPE_FROM + REF_END * PER_CHAR;
const SHOWN_AT = HEARD_AT + 650;

export function HearDemo() {
  return (
    <Frame label="Scriptures · listening to the sermon" loopMs={9500} stillAt={9000}>
      {(t) => {
        const typed = Math.max(0, Math.min(SPOKEN.length, Math.floor((t - TYPE_FROM) / PER_CHAR)));
        const heard = t >= HEARD_AT;
        const shown = t >= SHOWN_AT;
        return (
          <div className="grid items-center gap-5 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] [&>*]:min-w-0">
            <div>
              <p className="min-h-[5.2em] text-[17px] leading-relaxed text-ink">
                {typed <= REF_START ? (
                  SPOKEN.slice(0, typed)
                ) : (
                  <>
                    {SPOKEN.slice(0, REF_START)}
                    <mark className={`rounded px-0.5 transition-colors duration-300 ${heard ? "bg-accent-fill/20 font-semibold text-accent" : "bg-transparent text-ink"}`}>{SPOKEN.slice(REF_START, Math.min(typed, REF_END))}</mark>
                    {SPOKEN.slice(REF_END, typed)}
                  </>
                )}
                <Caret />
              </p>
              <p className={`mt-4 flex items-center gap-2 text-sm transition-opacity duration-300 ${heard ? "opacity-100" : "opacity-0"}`}>
                <span className={`inline-flex h-7 items-center rounded-full px-3 font-semibold transition-colors ${shown ? "bg-accent-fill/15 text-accent" : "bg-surface-2 text-muted"}`}>{shown ? "Romans 8:28 on screen" : "Heard Romans 8:28"}</span>
                {shown && <span className="text-faint tabular-nums">0.65 s</span>}
              </p>
            </div>
            <Screen slide={verse(KJV, "KJV")} visible={shown} />
          </div>
        );
      }}
    </Frame>
  );
}

// ---------------------------------------------------------------------------
// Scriptures: the translation the preacher asks for.

const ASK = "Let me read that again in the Berean.";
const ASK_FROM = 1200;
const SWITCH_AT = ASK_FROM + ASK.length * PER_CHAR + 500;

export function TranslationDemo() {
  return (
    <Frame label="Scriptures · the translation they ask for" loopMs={8500} stillAt={8000}>
      {(t) => {
        const typed = Math.max(0, Math.min(ASK.length, Math.floor((t - ASK_FROM) / PER_CHAR)));
        const switched = t >= SWITCH_AT;
        return (
          <div className="space-y-4">
            <Screen slide={switched ? verse(BSB, "BSB") : verse(KJV, "KJV")} visible />
            <p className="flex min-h-[1.6em] flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-ink">
              <span>
                {ASK.slice(0, typed)}
                <Caret />
              </span>
              <span className={`inline-flex h-7 items-center rounded-full bg-accent-fill/15 px-3 text-sm font-semibold text-accent transition-opacity duration-300 ${switched ? "opacity-100" : "opacity-0"}`}>Switched to BSB</span>
            </p>
          </div>
        );
      }}
    </Frame>
  );
}

// ---------------------------------------------------------------------------
// Song Lyrics: following the singing.

const SUNG = "Amazing grace how sweet the sound that saved a wretch like me I once was lost but now am found";
const SUNG_FROM = 400;
const SUNG_PER_CHAR = 68;
const SLIDE_AT = [SUNG.indexOf("how sweet"), SUNG.indexOf("lost but")];

export function FollowDemo() {
  return (
    <Frame label="Song Lyrics · following the worship team" loopMs={9500} stillAt={8500}>
      {(t) => {
        const typed = Math.max(0, Math.min(SUNG.length, Math.floor((t - SUNG_FROM) / SUNG_PER_CHAR)));
        const active = typed >= SLIDE_AT[1] ? 1 : typed >= SLIDE_AT[0] ? 0 : -1;
        const words = SUNG.slice(0, typed).split(" ").slice(-8).join(" ");
        return (
          <div className="space-y-4">
            <Screen slide={active >= 0 ? lyric(AMAZING_GRACE[active]) : null} visible={active >= 0} look={theme("royal")} />
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
              <p className="min-h-[1.6em] truncate text-[15px] text-muted italic">
                {words}
                <Caret />
              </p>
              <ol className="flex gap-1.5">
                {AMAZING_GRACE.map((_, i) => (
                  <li key={i} className={`h-7 rounded-full px-3 text-xs leading-7 font-bold transition ${i === active ? "bg-ink text-bg" : "bg-surface-2 text-muted"}`}>
                    Slide {i + 1}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        );
      }}
    </Frame>
  );
}

// ---------------------------------------------------------------------------
// Slides: announcements before the service, then a countdown.

const WELCOME: Slide = { kind: "text", label: "Welcome", heading: "Welcome", translation: "", lines: [{ verse: 0, text: "Service starts at 9am" }, { verse: 0, text: "Children's church in the hall" }] };
const SLIDE_MS = 3500;

export function SlidesDemo() {
  return (
    <Frame label="Slides · before the service" loopMs={SLIDE_MS * 2} stillAt={SLIDE_MS + 200}>
      {(t) => {
        const countdown = t >= SLIDE_MS;
        // Counts down from 9:59 as the loop runs.
        const slide: Slide = countdown ? { kind: "countdown", label: "Countdown", translation: "", lines: [], message: "Service starts in", after: "Welcome!", until: Date.now() + 599_000 - (t - SLIDE_MS) } : WELCOME;
        return (
          <div className="space-y-4">
            <Screen slide={slide} visible look={theme("midnight")} />
            <ol className="flex gap-1.5">
              {["Welcome", "Countdown"].map((name, i) => (
                <li key={name} className={`h-7 rounded-full px-3 text-xs leading-7 font-bold transition ${(countdown ? 1 : 0) === i ? "bg-ink text-bg" : "bg-surface-2 text-muted"}`}>
                  {name}
                </li>
              ))}
              <li className="h-7 px-1 text-xs leading-7 text-faint">plays round on its own</li>
            </ol>
          </div>
        );
      }}
    </Frame>
  );
}
