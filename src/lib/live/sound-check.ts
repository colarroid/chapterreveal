// Is the service being heard properly? A room mic, a quiet feed or the wrong
// input shows up as a low level or as few words coming out. A prayer or a song
// can do that for a while, so it only counts when it holds for minutes on end.
// One good minute starts the count again.
//
// At the very start it's quicker: sound coming in with not one word made out
// is the wrong input far more often than not, and that's the moment the
// operator is still at the desk to change it.

/** How long it has to go on before it's kept in the service's record. */
export const POOR_SOUND_MS = 8 * 60_000;

/** Said beside the audio input sooner: it's only a few quiet words there. */
export const SAY_LOW_MS = 4 * 60_000;

/** At the start: this long of sound with no words at all. */
export const EARLY_MS = 90_000;

const MINUTE_MS = 60_000;
/** Twice the level the console calls silent. */
const LOW_RMS = 0.006;
/** The share of a minute that has to be that low. */
const LOW_SHARE = 0.8;
/** Speech runs at over 100 words a minute: fewer than this isn't being made out. */
const FEW_WORDS = 5;
/**
 * A low level with this many words made out in the minute is a quiet feed
 * that's heard perfectly well: nothing to change. At The Habitat Church
 * (2026-12-23) "Sound is low" was up for 56 minutes over a sermon coming
 * through at 60 to 170 words a minute.
 */
export const HEARD_WORDS = 30;

export class SoundCheck {
  private minuteStart = 0;
  private samples = 0;
  private low = 0;
  private said = 0;
  private poorSince: number | null = null;
  // Since the start, until the first word.
  private started = 0;
  private heardAny = false;
  private earlySamples = 0;
  private earlyLoud = 0;

  /** From the start, and again whenever the count shouldn't run: the connection being down isn't the sound's fault. */
  reset(now: number) {
    this.minuteStart = now;
    this.samples = 0;
    this.low = 0;
    this.said = 0;
    this.poorSince = null;
    this.started = now;
    this.earlySamples = 0;
    this.earlyLoud = 0;
  }

  level(rms: number) {
    this.samples++;
    if (rms < LOW_RMS) this.low++;
    if (!this.heardAny) {
      this.earlySamples++;
      if (rms >= LOW_RMS) this.earlyLoud++;
    }
  }

  words(text: string) {
    const n = text.trim().split(/\s+/).filter(Boolean).length;
    this.said += n;
    if (n) this.heardAny = true;
  }

  /** Call it every few seconds. True once sound has been poor for long enough. */
  isPoor(now: number, forMs = POOR_SOUND_MS): boolean {
    if (now - this.minuteStart >= MINUTE_MS) {
      const quiet = this.samples === 0 || this.low / this.samples >= LOW_SHARE;
      if ((quiet && this.said < HEARD_WORDS) || this.said < FEW_WORDS) this.poorSince ??= this.minuteStart;
      else this.poorSince = null;
      this.minuteStart = now;
      this.samples = 0;
      this.low = 0;
      this.said = 0;
    }
    const early = !this.heardAny && now - this.started >= EARLY_MS && this.earlySamples > 0 && this.earlyLoud / this.earlySamples >= 0.5;
    return early || (this.poorSince !== null && now - this.poorSince >= forMs);
  }
}
