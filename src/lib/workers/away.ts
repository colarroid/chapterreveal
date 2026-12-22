// The console's indexes, built on another thread where there is one, or on
// the page in small pieces (build-away.ts). Apart from the indexes' own files:
// the worker reads those, and must not lead back to what starts the worker.

import type { Translation } from "@/lib/scripture/bible";
import { WordOverlap } from "@/lib/scripture/word-overlap";
import { keepPlain, warmWords as warmHere, wordsReady } from "@/lib/scripture/word-search";
import { SongIndex, type IndexedSong } from "@/lib/songs/matcher";
import { buildAway } from "./build-away";

/** The song library's index; the console keeps its old one until this is ready. */
export async function songIndexFor(songs: IndexedSong[]): Promise<SongIndex> {
  const packed = await buildAway({ kind: "songs", songs: songs.map((s) => ({ slides: s.slides, heard: s.heard })) });
  return packed ? new SongIndex(songs, packed) : SongIndex.build(songs);
}

/** How rare each word is in these Bibles. */
export async function wordOverlapFor(bibles: Translation[]): Promise<WordOverlap> {
  const counted = await buildAway({ kind: "overlap", bibles: bibles.map((t) => ({ books: t.books })) });
  return counted ? new WordOverlap(bibles, counted.df, counted.verses) : WordOverlap.build(bibles);
}

/** Gets a translation ready to be searched by its words, before the first search. */
export async function warmWords(t: Translation): Promise<void> {
  if (wordsReady(t)) return;
  const plain = await buildAway({ kind: "plain", books: t.books });
  if (plain === null || !keepPlain(t, plain)) await warmHere(t);
}
