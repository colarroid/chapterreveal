// Learning how the transcriber hears a song, so songs it can't transcribe
// (Yoruba, Igbo, Hausa, Pidgin: the English model turns them into English-
// shaped nonsense) are still recognised the next time they're sung.
//
// While a song is on screen, every finished line heard is a sample of how
// that song comes out of the transcriber. The lines its lyrics already
// explain teach nothing; a line that clearly belongs to another song (a
// chorus they share, or the wrong song left up) must not be learned. What's
// left is kept per church, with the slide that was up, and indexed beside
// the lyrics (IndexedSong.heard). After one service the song is found from
// those sounds; every service after that confirms them.

import { words, type SongIndex } from "./matcher";

/** A finished line heard while a song was on screen. */
export interface HeardLine {
  text: string;
  /** The slide on screen when it was heard. */
  slide: number;
}

/** A line worth keeping for a song: how it was heard, on which slide. */
export interface Sound {
  slide: number;
  /** The words as heard, normalised and joined, at most 300 characters. */
  line: string;
}

/** Shorter lines are too little to learn from (or to match later). */
const MIN_WORDS = 4;
/** A song on screen for less than this taught nothing: a slip, or a test. */
export const MIN_SHOWN_MS = 30_000;
/** The most lines kept from one performance. */
const MAX_LINES = 60;

/**
 * The lines to learn for `songId` from one performance. `index` is the
 * library as it stands (with earlier learned sounds), `song` the song's
 * place in it.
 */
export function pickSounds(lines: HeardLine[], songId: string, index: SongIndex, song: number): Sound[] {
  const out = new Map<string, Sound>();
  for (const h of lines) {
    const w = words(h.text);
    if (w.length < MIN_WORDS) continue;
    const line = w.join(" ").slice(0, 300);
    if (out.has(line)) continue;
    // Already explained by this song's words (lyrics or sounds learned before).
    const own = index.match(line, null, { only: song });
    if (own?.confident) continue;
    // Clearly another song's: a shared chorus, or the wrong song left up.
    const any = index.match(line, null);
    if (any?.confident && index.songs[any.song]?.id !== songId) continue;
    out.set(line, { slide: h.slide, line });
    if (out.size >= MAX_LINES) break;
  }
  return [...out.values()];
}

/** Learned sounds from the database, grouped by song for the index. */
export function soundsBySong(rows: { song_id: string; slide: number; line: string }[]): Map<string, { slide: number; text: string }[]> {
  const m = new Map<string, { slide: number; text: string }[]>();
  for (const r of rows) {
    const list = m.get(r.song_id) ?? [];
    list.push({ slide: r.slide, text: r.line });
    m.set(r.song_id, list);
  }
  return m;
}
