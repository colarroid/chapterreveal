"use client";

import { Plus } from "lucide-react";
import { memo, useDeferredValue, useMemo, type RefObject } from "react";
import { SearchField } from "@/components/search-field";
import { Button, Dots } from "@/components/ui";
import { useLiveValue, type LiveValue } from "@/lib/live/live-value";
import { songBody } from "@/lib/songs/songs";
import type { FullSong } from "@/lib/songs/store";
import { PublicSongRow, usePublicSongSearch } from "./public-library";
import type { SongFields } from "./song-editor";
import { LibraryRow } from "./song-parts";
import { SongWebSearch } from "./song-web-search";
import type { LibrarySong } from "./worship";

/** Library rows drawn at once: a big library is searched, not scrolled. */
const SHOWN = 300;

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

interface Found {
  /** The church's library, as listed. */
  library: LibrarySong[];
  /** Its songs' words, once loaded: a line of a song finds it too. */
  songs: FullSong[] | null;
  /** ReedArk library songs already in it. */
  copied: Set<string>;
  currentId: string | null;
  /** The songs of the playlist chosen, if one is. */
  playlist: string[] | null;
  /** All kept the same between draws (or every row is drawn again each time the console is). */
  onOpen: (id: string) => void;
  onAdd: (id: string) => void;
  onEdit?: (id: string) => void;
  onRemove?: (id: string) => void;
  onReset?: (id: string) => void;
  onCopy: (id: string) => Promise<string | void>;
  /** A song found online. */
  onFound: (song: SongFields) => void;
  onAddSong: () => void;
}

/**
 * The search box and the library under it. What's typed is drawn here, not by
 * the console (which only holds it, so it's still there after a song is
 * edited in the list's place): a letter redraws the box at once, and the list just after
 * (dropped for the next letter if that comes first): each used to redraw the
 * whole console (measured 2026-12-22).
 */
export const SongSearch = memo(function SongSearch({ words, searchBox, ...found }: Found & { words: LiveValue<string>; searchBox: RefObject<HTMLInputElement | null> }) {
  const query = useLiveValue(words);
  const typed = useDeferredValue(query.trim());
  return (
    <>
      <div data-tour="song-search">
        <SearchField label="Find a song" inputRef={searchBox} value={query} onChange={(e) => words.set(e.target.value)} onKeyDown={(e) => e.key === "Escape" && (words.set(""), e.currentTarget.blur())} placeholder="Find a song" />
      </div>
      <SongsFound typed={typed} {...found} />
    </>
  );
});

const SongsFound = memo(function SongsFound({ typed, library, songs, copied, currentId, playlist, onOpen, onAdd, onEdit, onRemove, onReset, onCopy, onFound, onAddSong }: Found & { typed: string }) {
  const folded = useMemo(() => {
    const words = new Map((songs ?? []).map((s) => [s.id, fold(songBody(s.slides))]));
    return library.map((s) => ({ s, key: fold(`${s.title} ${s.author} ${s.firstLine}`), words: words.get(s.id) ?? "" }));
  }, [library, songs]);
  const matches = useMemo(() => {
    const q = fold(typed);
    if (!q) return library;
    return folded.filter(({ key, words }) => key.includes(q) || (q.length >= 3 && words.includes(q))).map(({ s }) => s);
  }, [folded, library, typed]);
  // One search for every song: the church's library first (above, at once),
  // then ReedArk library songs it hasn't added yet, each with its Add button.
  const publicSearch = usePublicSongSearch(typed);
  const publicMatches = useMemo(() => (publicSearch.results ?? []).filter((s) => !copied.has(s.id)), [publicSearch.results, copied]);

  return (
    <ol className="min-h-0 flex-1 overflow-y-auto">
      {matches.slice(0, SHOWN).map((s) => (
        <LibraryRow
          key={s.id}
          song={s}
          active={s.id === currentId}
          inSetlist={!!playlist?.includes(s.id)}
          onAdd={playlist ? onAdd : undefined}
          onEdit={onEdit}
          onRemove={onRemove}
          onReset={onReset}
          onOpen={onOpen}
        />
      ))}
      {matches.length > SHOWN && <li className="px-3 py-3 text-center text-xs text-muted">{(matches.length - SHOWN).toLocaleString()} more. Search to narrow the list.</li>}
      {/* Songs from the ReedArk library, after the church's own. */}
      {typed.length >= 2 && publicMatches.length > 0 && (
        <>
          <li className="console-label px-3 pt-4 pb-1 text-faint">From the ReedArk library</li>
          {publicMatches.map((s) => (
            <PublicSongRow key={s.id} song={s} onCopy={onCopy} />
          ))}
        </>
      )}
      {typed && publicSearch.searching && (
        <li className="flex items-center justify-center gap-2 px-3 py-3 text-xs text-muted">
          <Dots /> Searching the library
        </li>
      )}
      {typed && matches.length === 0 && publicMatches.length === 0 && !publicSearch.searching && (
        <li className="px-3 py-8 text-center text-sm text-muted">
          {typed.length >= 2 ? (
            // The "no match" line goes once the web search starts.
            <SongWebSearch
              key={typed}
              query={typed}
              hint="No songs match, here or in the ReedArk library."
              onFound={onFound}
            />
          ) : (
            "No songs match, here or in the ReedArk library."
          )}
        </li>
      )}
      {/* Found some, but not the one: the same search online. */}
      {typed.length >= 2 && (matches.length > 0 || publicMatches.length > 0) && !publicSearch.searching && (
        <li className="mx-3 mt-4 mb-2 border-t border-line pt-4 text-center text-sm text-muted">
          <SongWebSearch
            key={typed}
            query={typed}
            hint="Not this song?"
            onFound={onFound}
          />
        </li>
      )}
      {library.length === 0 && !typed && (
        <li className="px-4 py-10 text-center">
          <p className="text-sm text-muted">No songs yet. Search above, or add your own.</p>
          <div className="mt-4 flex justify-center gap-2">
            <Button size="sm" variant="secondary" onClick={onAddSong}>
              <Plus size={13} /> Add song
            </Button>
          </div>
        </li>
      )}
    </ol>
  );
});
