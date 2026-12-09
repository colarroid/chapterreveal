// Words changed for today's service (a choir that sings it differently), kept
// in this tab for the day, and a song's slide as the screen shows it.

import type { Slide } from "@/lib/scripture/bible";
import type { FullSong } from "@/lib/songs/store";

/** Per song, per slide index: the words as they'll be sung today. */
export type Edits = Record<string, Record<number, string>>;

const EDITS_KEY = "scripture.worshipEdits";
/** Edits for today are forgotten after this long. */
const EDITS_FOR_MS = 12 * 60 * 60_000;
export function loadEdits(churchId: string): Edits {
  try {
    const raw = sessionStorage.getItem(`${EDITS_KEY}:${churchId}`);
    if (!raw) return {};
    const { at, edits } = JSON.parse(raw) as { at: number; edits: Edits };
    return Date.now() - at < EDITS_FOR_MS ? edits : {};
  } catch {
    return {};
  }
}
export function keepEdits(churchId: string, edits: Edits) {
  try {
    sessionStorage.setItem(`${EDITS_KEY}:${churchId}`, JSON.stringify({ at: Date.now(), edits }));
  } catch {}
}

export function withEdits(song: FullSong, edits: Edits): FullSong {
  const e = edits[song.id];
  if (!e || !Object.keys(e).length) return song;
  return { ...song, slides: song.slides.map((s, i) => (e[i] !== undefined ? { ...s, text: e[i] } : s)) };
}

export function toSlide(song: FullSong, i: number): Slide | null {
  const s = song.slides[i];
  if (!s) return null;
  return {
    kind: "song",
    label: `${song.title} (${i + 1}/${song.slides.length})`,
    lines: s.text.split("\n").map((text) => ({ verse: 0, text })),
    translation: "",
    copyright: song.copyright || undefined,
  };
}

