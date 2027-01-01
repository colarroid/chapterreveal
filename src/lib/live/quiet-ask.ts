// A service gone quiet: over, or in a part the microphone doesn't hear (long
// praise by a pulpit mic)? Ten minutes of silence used to end it without a
// word, and New Heritage's crossover (2026-12-31) ended in its new-year
// praise: what the preacher came back to say was lost. Now the operator is
// asked, with the time left counting down. "Yes" and it goes on, asked again
// after as long a quiet; "No", or nobody answering, and it ends. Sound heard
// or anything put on the screen meanwhile answers for them.

/** Asked, then this long to answer before the service ends. */
export const QUIET_ANSWER_MS = 5 * 60_000;
/** Not checked for this long: the computer was asleep, so nobody was asked. */
const ASLEEP_MS = 3 * 60_000;

export type QuietState = "on" | "end" | { asked: number };

export class QuietAsk {
  /** "Yes" pressed: quiet is counted from here. */
  private kept = -Infinity;
  private asked: number | null = null;
  private checked: number;

  constructor(now: number) {
    this.checked = now;
  }

  /** "Yes, it's still going on." */
  keep(now: number) {
    this.kept = now;
    this.asked = null;
  }

  /** Every few seconds: the last words and the last sound heard, and how long without each before it's asked. */
  check(now: number, heard: { words: number; sound: number }, limits: { quietMs: number; wordlessMs: number }): QuietState {
    const slept = now - this.checked > ASLEEP_MS;
    this.checked = now;
    const due = Math.min(Math.max(heard.words, heard.sound, this.kept) + limits.quietMs, Math.max(heard.words, this.kept) + limits.wordlessMs);
    if (now < due) {
      this.asked = null;
      return "on";
    }
    // A laptop that slept for hours after church and woke (RCCG LP70, 2026-12-07): over long ago.
    if (slept && now - due >= QUIET_ANSWER_MS) return "end";
    this.asked ??= now;
    return now - this.asked >= QUIET_ANSWER_MS ? "end" : { asked: this.asked };
  }
}
