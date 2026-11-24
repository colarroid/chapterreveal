import type { SongSlide } from "./songs";

// A song as the worship console has it: shared by the console (lib/songs/store)
// and the server that sends the library to it (api/songs/library).

export interface FullSong {
  id: string;
  title: string;
  author: string;
  copyright: string;
  ccli_number: string;
  slides: SongSlide[];
  /** The church's own version (its edit of the library song). */
  edited?: boolean;
  /** In the church's library; otherwise only in ReedArk's, for detection. */
  inLibrary?: boolean;
}

/** A tag (church_songs) with its library song: the church's version wins where it has one. */
export interface TagRow {
  song_id: string;
  title: string | null;
  author: string | null;
  slides: SongSlide[] | null;
  songs: { title: string; author: string; copyright: string; ccli_number: string; slides: SongSlide[] } | null;
}

export const TAG_COLUMNS = "song_id, title, author, slides, songs(title, author, copyright, ccli_number, slides)";

/** A tag as the console's song: the church's version, else the library's. */
export function fromTag(t: TagRow): FullSong | null {
  const s = t.songs;
  if (!s) return null;
  return {
    id: t.song_id,
    title: t.title ?? s.title,
    author: t.author ?? s.author,
    copyright: s.copyright,
    ccli_number: s.ccli_number,
    slides: t.slides ?? s.slides,
    edited: t.slides !== null || t.title !== null,
    inLibrary: true,
  };
}
