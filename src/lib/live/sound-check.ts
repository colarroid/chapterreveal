// Is the service being heard properly? A room mic, a quiet feed or the wrong
// input shows up as a low level or as few words coming out. A prayer or a song
// can do that for a while, so it only counts when it holds for minutes on end.
// One good minute starts the count again.

/** How long it has to go on before the operator is told. */
export const POOR_SOUND_MS = 8 * 60_000;

const MINUTE_MS = 60_000;
/** Twice the level the console calls silent. */
const LOW_RMS = 0.006;
/** The share of a minute that has to be that low. */
const LOW_SHARE = 0.8;
/** Speech runs at over 100 words a minute: fewer than this isn't being made out. */
const FEW_WORDS = 5;

export class SoundCheck {
  private minuteStart = 0;
  private samples = 0;
  private low = 0;
  private said = 0;
  private poorSince: number | null = null;

  /** From the start, and again whenever the count shouldn't run: the connection being down isn't the sound's fault. */
  reset(now: number) {
    this.minuteStart = now;
    this.samples = 0;
    this.low = 0;
    this.said = 0;
    this.poorSince = null;
  }

  level(rms: number) {
    this.samples++;
    if (rms < LOW_RMS) this.low++;
  }

  words(text: string) {
    this.said += text.trim().split(/\s+/).filter(Boolean).length;
  }

  /** Call it every few seconds. True once sound has been poor for long enough. */
  isPoor(now: number): boolean {
    if (now - this.minuteStart >= MINUTE_MS) {
      const quiet = this.samples === 0 || this.low / this.samples >= LOW_SHARE;
      if (quiet || this.said < FEW_WORDS) this.poorSince ??= this.minuteStart;
      else this.poorSince = null;
      this.minuteStart = now;
      this.samples = 0;
      this.low = 0;
      this.said = 0;
    }
    return this.poorSince !== null && now - this.poorSince >= POOR_SOUND_MS;
  }
}
