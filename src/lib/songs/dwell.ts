// How long a church keeps each card of a song up, learned from its own
// services (song_detections, kind "shown"): the time from a card going up
// to the next card of the same song. Most of the time nothing is heard
// during singing (2026-12-06: no words at all in the 90 s before 69% of
// operators' next-card moves, on 28 services; the laptop mostly hears the
// lead's mic), so the time a card has been up is often the best sign that
// the next one is due. The console only points at it; it never moves.

export type Shown = { service_id: string; song_id: string | null; slide: number | null; at: string };

/** A card's time too short (skipped through) or too long (left up, a pause) to learn from. */
const MIN_MS = 3_000;
const MAX_MS = 5 * 60_000;
/** Times needed before a card's, a song's, or the church's own typical time is used. */
const CARD_N = 2;
const SONG_N = 3;
const CHURCH_N = 10;

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export interface Dwell {
  /** Typical milliseconds this card stays up, or null when there's nothing to go on. */
  typical(songId: string, slide: number): number | null;
}

export function learnDwell(rows: Shown[]): Dwell {
  const card = new Map<string, number[]>();
  const song = new Map<string, number[]>();
  const all: number[] = [];
  const sorted = rows.filter((r) => r.song_id && r.slide !== null).sort((a, b) => a.service_id.localeCompare(b.service_id) || Date.parse(a.at) - Date.parse(b.at));
  for (let i = 0; i + 1 < sorted.length; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (a.service_id !== b.service_id || a.song_id !== b.song_id || a.slide === b.slide) continue;
    const ms = Date.parse(b.at) - Date.parse(a.at);
    if (ms < MIN_MS || ms > MAX_MS) continue;
    const k = `${a.song_id}:${a.slide}`;
    card.set(k, [...(card.get(k) ?? []), ms]);
    song.set(a.song_id!, [...(song.get(a.song_id!) ?? []), ms]);
    all.push(ms);
  }
  const church = all.length >= CHURCH_N ? median(all) : null;
  return {
    typical(songId, slide) {
      const c = card.get(`${songId}:${slide}`);
      if (c && c.length >= CARD_N) return median(c);
      const s = song.get(songId);
      if (s && s.length >= SONG_N) return median(s);
      return church;
    },
  };
}

/** A card up this long is never "due" sooner: the operator has barely put it up. */
export const DUE_AFTER_MIN_MS = 8_000;

/** Whether the next card is due: this one has been up for its typical time. */
export function nextDue(dwell: Dwell, songId: string, slide: number, upMs: number): boolean {
  const t = dwell.typical(songId, slide);
  return t !== null && upMs >= Math.max(t, DUE_AFTER_MIN_MS);
}
