// Can ReedArk hear the singers? Over three weeks of services (2026-12-24), of
// 95 songs up for a minute or more, 23 were recognised: for 39 hardly a word
// came through, and for 30 the words that did weren't the song's. The
// laptop was getting the main mic, or the room, not the singers. Lyrics can't
// follow what isn't heard, so the operator is told, with what to change.
//
// Told only while a song is really being sung: the operator is stepping
// through its slides. Lyrics left up while someone talks aren't singing.
// Checked on four weeks of services: of 474 moments it would have spoken up
// at, the song's own words were coming through at 3.

import { words } from "./matcher";

/** Slides put up within this long are the song being sung… */
export const STEPS_MS = 2 * 60_000;
/** …at least this many of them, the first at least NOT_AFTER_MS ago. */
const STEPS = 2;
/** Sung this long with nothing of the song heard: the singers aren't reaching ReedArk. */
export const NOT_AFTER_MS = 60_000;
/** Longer once they have been heard in this service: a quiet verse or the band playing isn't a wrong feed. */
export const NOT_AFTER_HEARD_MS = 2 * 60_000;
/** A clear line of the song counts for this long. */
export const HEARD_FOR_MS = 90_000;
/** No slide put up for this long: the singing's over, nothing to say. */
export const OVER_MS = 3 * 60_000;
/** A line matching the song this well is the singers, clearly (lib/songs/matcher.ts scores). */
export const CLEAR_SCORE = 2;

/** "clear": the song's words come through. "not": it's being sung and they don't. "unknown": can't say. */
export type Singers = "clear" | "not" | "unknown";

export class SingersHeard {
  private steps: number[] = [];
  /** The last line that was at all the song, and the last that clearly was. */
  private matched = -Infinity;
  private clear = -Infinity;
  private not = false;

  /** A slide of a song went on the screen. `readable`: in words the transcriber knows (mostlyEnglish). */
  step(now: number, readable: boolean) {
    // A song it can't read is no sign of the sound, either way.
    if (!readable) {
      this.steps = [];
      this.not = false;
      return;
    }
    this.steps = this.steps.filter((t) => now - t <= OVER_MS);
    this.steps.push(now);
  }

  /** A finished line, and how well it matched the song on screen (0: it didn't). */
  line(score: number, now: number) {
    if (score <= 0) return;
    this.matched = now;
    this.not = false;
    if (score >= CLEAR_SCORE) this.clear = now;
  }

  /** Nothing could be heard (the connection was down, the input was changed), or the song came off: the count starts again. */
  restart() {
    this.steps = [];
    this.not = false;
  }

  /** Another service. */
  reset() {
    this.restart();
    this.matched = this.clear = -Infinity;
  }

  state(now: number): Singers {
    if (now - this.clear < HEARD_FOR_MS) return "clear";
    const last = this.steps[this.steps.length - 1] ?? -Infinity;
    if (now - last > OVER_MS) this.not = false;
    if (!this.not) {
      const recent = this.steps.filter((t) => now - t <= STEPS_MS);
      const wait = this.matched === -Infinity ? NOT_AFTER_MS : NOT_AFTER_HEARD_MS;
      this.not = recent.length >= STEPS && now - recent[0] >= NOT_AFTER_MS && now - this.matched >= wait;
    }
    return this.not ? "not" : "unknown";
  }
}

const COMMON = new Set("the you is my and of to in your i we he for me on with are who his our it all be so that this will".split(" "));
/** The share of everyday English words in English lyrics is about 30%; in Yoruba or Igbo ones, a few in a hundred. */
const ENGLISH_SHARE = 0.12;

/**
 * Whether a song's words are ones the transcriber can make out. It listens in
 * English: a song in Yoruba or Igbo isn't recognised however well the
 * singers are heard, so nothing is said about the sound.
 */
export function mostlyEnglish(slides: { text: string }[]): boolean {
  const all = slides.flatMap((s) => words(s.text));
  return all.length > 0 && all.filter((w) => COMMON.has(w)).length / all.length >= ENGLISH_SHARE;
}
