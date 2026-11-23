// Slides that go up when something is said (migration 0096).
//
// A cue is a slide and the moment it's for, in the church's own words ("the
// offering, giving or tithes"). During a service the Slides console keeps the
// last minute of words the listening console heard (lib/live/heard.ts), and
// every so often, while new words come in, asks the AI (api/slides/cue)
// whether one of the church's moments is starting now. It understands the
// meaning, not the words: "let's honour God with our substance" is the
// offering. A cue suggests its slide (a card to press) or, when the AI is
// sure, puts it up by itself.
//
// And each time a slide goes up during a service, what was said before it is
// kept (slide_moments): what the church does by hand today, to learn from.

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
/** The words sent to the AI: the last this long. */
export const ASK_WINDOW_MS = 45_000;
/** The words kept with a slide that went up: the last this long. */
export const SAID_WINDOW_MS = 90_000;
/** At most one question to the AI this often. */
export const ASK_EVERY_MS = 10_000;
/** And only once this many new words have been heard since the last. */
export const MIN_NEW_WORDS = 8;
/** A cue that just fired (or was offered) isn't offered again for this long. */
export const COOLDOWN_MS = 10 * 60_000;
/** A suggestion's card stays this long unless pressed or closed. */
export const SUGGESTION_MS = 45_000;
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

  /** Whether to ask the AI now: enough new words, and long enough since the last time. */
  due(now: number, lastAsked: number): boolean {
    return this.fresh >= MIN_NEW_WORDS && now - lastAsked >= ASK_EVERY_MS;
  }

  /** Asked: the words so far are no longer new. */
  asked() {
    this.fresh = 0;
  }
}

/** The AI's answer, read safely: one of the cues it was given, or none. */
export function readCueAnswer(raw: unknown, ids: readonly string[]): { cue: string | null; sure: boolean; why: string } {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const cue = typeof o.moment === "string" && ids.includes(o.moment) ? o.moment : null;
  return { cue, sure: cue !== null && o.sure === true, why: typeof o.why === "string" ? o.why.slice(0, 200) : "" };
}

/** A cue's description from the box, tidied: one line, within the limit. */
export const cleanWhat = (text: string) => text.replace(/\s+/g, " ").trim().slice(0, MAX_WHAT);
