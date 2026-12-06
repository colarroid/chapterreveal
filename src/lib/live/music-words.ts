// Music heard for minutes with hardly a word: during worship, the laptop is
// most likely getting only the main (preaching) mic, not the singers. On 28
// services (2026-12-06) no words at all were heard in the 90 s before 69% of
// operators' next-card moves. The operator is told once, with what helps:
// a feed from the desk that includes the singers' mics.

/** How long to judge over, how much of it loud, and how few words count as "hardly any". */
export const MUSIC_WINDOW_MS = 3 * 60_000;
const LOUD_SHARE = 0.8;
const FEW_WORDS = 12;

export class MusicWithoutWords {
  private since: number;
  private samples: { at: number; loud: boolean }[] = [];
  private heard: { at: number; n: number }[] = [];
  constructor(now: number) {
    this.since = now;
  }
  /** A fresh count (the connection dropped: words couldn't be heard). */
  reset(now: number) {
    this.since = now;
    this.samples = [];
    this.heard = [];
  }
  /** Whether it was loud just now (a sample every few seconds). */
  level(loud: boolean, now: number) {
    this.samples.push({ at: now, loud });
    this.samples = this.samples.filter((s) => now - s.at <= MUSIC_WINDOW_MS);
  }
  /** A finished line heard. */
  words(text: string, now: number) {
    const n = text.split(/\s+/).filter(Boolean).length;
    if (n) this.heard.push({ at: now, n });
    this.heard = this.heard.filter((h) => now - h.at <= MUSIC_WINDOW_MS);
  }
  is(now: number): boolean {
    if (now - this.since < MUSIC_WINDOW_MS || this.samples.length < 10) return false;
    const recent = this.samples.filter((s) => now - s.at <= MUSIC_WINDOW_MS);
    const loud = recent.filter((s) => s.loud).length / recent.length;
    const words = this.heard.filter((h) => now - h.at <= MUSIC_WINDOW_MS).reduce((a, h) => a + h.n, 0);
    return loud >= LOUD_SHARE && words < FEW_WORDS;
  }
}
