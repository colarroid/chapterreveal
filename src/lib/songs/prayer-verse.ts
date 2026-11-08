// A verse spoken in the Song Lyrics console, when it's prayer and not singing.
// At Hope Nation (2026-11-08) the worship leader said Isaiah 43:19 twice
// between songs and it never went up: the Song Lyrics console doesn't listen
// for scripture. Now a reference said clearly, with no singing for a while,
// is offered as a card that opens it in Scriptures. While they sing, nothing:
// songs quote scripture all the time.

import { KJV_SHAPE } from "@/lib/scripture/kjv-shape";
import { detect, refKey, type VerseRef } from "@/lib/scripture/parser";

/** No singing for this long: it's prayer or talk, not a song. */
export const SINGING_QUIET_MS = 20_000;
/** The same verse isn't offered again for this long. */
const AGAIN_MS = 5 * 60_000;
/** Only references said in full ("Isaiah forty three nineteen"). */
const MIN_CONFIDENCE = 0.85;

export class PrayerVerse {
  private lastSung = -Infinity;
  private offered = new Map<string, number>();

  /**
   * A finished line heard. `singing`: the line matched a song, or sounds like
   * singing one that isn't in ReedArk. Returns the verse to offer, if any.
   */
  hear(text: string, singing: boolean, now: number): VerseRef | null {
    if (singing) {
      this.lastSung = now;
      return null;
    }
    if (now - this.lastSung < SINGING_QUIET_MS) return null;
    const found = detect(text, KJV_SHAPE).detections.filter((d) => d.kind === "explicit" && d.confidence >= MIN_CONFIDENCE && d.ref.verseStart !== undefined);
    const d = found[found.length - 1];
    if (!d) return null;
    const key = refKey(d.ref);
    if (now - (this.offered.get(key) ?? -Infinity) < AGAIN_MS) return null;
    this.offered.set(key, now);
    return d.ref;
  }

  reset() {
    this.lastSung = -Infinity;
    this.offered.clear();
  }
}
