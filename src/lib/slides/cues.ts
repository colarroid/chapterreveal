// Learning which slide goes up when something is said (migrations 0096 and
// 0097). During a service the Slides console keeps the last minute of words
// the listening console heard (lib/live/heard.ts): each slide put up keeps
// what was said before it (slide_moments), and every few seconds, while new
// words come in, what's being said now is compared with what was said before
// each of the church's slides went up in earlier services. The comparison is
// by meaning, on this computer, with the small open model the console already
// has for verses (lib/scripture/verse-match.ts: no AI service, no cost, no
// internet needed): "it's time to bring our seed" lands near "let's honour God
// with our substance". A close one is kept as a guess and graded against what
// the operator then did; nothing is shown or put up by itself until the
// guesses are right 98% of the time. (Until 2026-11-25 an AI service was
// asked instead, every 10 seconds: too costly to run.)
//
// slide_cues (a slide and the moment it's for, in the church's words) is
// there for when cues are set by hand; nothing uses it yet.

export type CueMode = "suggest" | "auto";

export interface SlideCue {
  id: string;
  slide_id: string;
  /** The moment, as the church describes it. */
  what: string;
  mode: CueMode;
  enabled: boolean;
}

/** How a slide went up: by hand, from a cue's card, or by a cue by itself. */
export type ShownHow = "hand" | "suggested" | "auto";

/** The most a moment's description says. */
export const MAX_WHAT = 300;
/** The words compared: the last this long (about as long as a slide's moment, CUE_TAIL). */
export const ASK_WINDOW_MS = 25_000;
/** The words kept with a slide that went up: the last this long. */
export const SAID_WINDOW_MS = 90_000;
/** Compared at most this often (on this computer: it costs nothing, a tenth of a second). */
export const ASK_EVERY_MS = 5_000;
/** And only once this many new words have been heard since the last. */
export const MIN_NEW_WORDS = 8;
/** A church with no slides to guess among yet is asked again after this long. */
export const NO_SLIDES_PAUSE_MS = 10 * 60_000;
/** Slides put up from one presentation within this long count as one moment. */
export const SAME_MOMENT_MS = 5 * 60_000;

const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** The words heard lately, finished lines only, oldest first. */
export class HeardWindow {
  private lines: { text: string; at: number }[] = [];
  private serviceId: string | null = null;
  /** Words since the last question to the AI. */
  private fresh = 0;

  /** A finished line heard in a service. A new service starts a new window. */
  add(serviceId: string, text: string, at: number) {
    const t = text.trim();
    if (!t) return;
    if (serviceId !== this.serviceId) {
      this.serviceId = serviceId;
      this.lines = [];
      this.fresh = 0;
    }
    this.lines.push({ text: t, at });
    this.fresh += words(t);
    // Nothing older than the longest window is ever read.
    const keep = at - Math.max(ASK_WINDOW_MS, SAID_WINDOW_MS);
    while (this.lines.length && this.lines[0].at < keep) this.lines.shift();
  }

  /** The service the words are from. */
  get service(): string | null {
    return this.serviceId;
  }

  /** The words of the last `ms`, as one text. */
  since(ms: number, now: number): string {
    return this.lines
      .filter((l) => l.at >= now - ms)
      .map((l) => l.text)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
  }

  /** Whether to compare now: enough new words, and long enough since the last time. */
  due(now: number, lastAsked: number): boolean {
    return this.fresh >= MIN_NEW_WORDS && now - lastAsked >= ASK_EVERY_MS;
  }

  /** Asked: the words so far are no longer new. */
  asked() {
    this.fresh = 0;
  }
}

/** Of what was said before a slide went up, the end: the moment itself. */
export const CUE_TAIL = 300;
/**
 * From this close (-1 to 1) what's said now is kept as a guess for its slide.
 * A first setting, to be tuned once guesses are graded: the same moment said
 * another way scored 0.75 to 0.93 for verses (lib/scripture/verse-match.ts).
 */
export const CUE_SCORE = 0.78;
/** And at least this much closer than any other slide, or it's not clear which. */
export const CUE_MARGIN = 0.02;

/** A slide to choose among: what was said before it went up before (and its cue, if one was set), as numbers. */
export interface CueCandidate {
  slideId: string;
  vectors: Float32Array[];
}

const dot = (a: Float32Array, b: Float32Array) => {
  let d = 0;
  for (let i = 0; i < a.length; i++) d += a[i] * b[i];
  return d;
};

/**
 * The slide what's said now (`heard`, as numbers) sounds like it's about
 * to go up for: its closest earlier moment close enough (CUE_SCORE), and
 * clearly closer than any other slide's (CUE_MARGIN). `onAir` is left out:
 * it's up already.
 */
export function closestCue(heard: Float32Array, candidates: readonly CueCandidate[], onAir: string | null): { slideId: string; score: number } | null {
  let best: { slideId: string; score: number } | null = null;
  let second = -1;
  for (const c of candidates) {
    if (c.slideId === onAir || !c.vectors.length) continue;
    const score = Math.max(...c.vectors.map((v) => dot(heard, v)));
    if (!best || score > best.score) {
      if (best) second = Math.max(second, best.score);
      best = { slideId: c.slideId, score };
    } else second = Math.max(second, score);
  }
  return best && best.score >= CUE_SCORE && best.score - second >= CUE_MARGIN ? best : null;
}

/** A cue's description from the box, tidied: one line, within the limit. */
export const cleanWhat = (text: string) => text.replace(/\s+/g, " ").trim().slice(0, MAX_WHAT);
