"use client";

import { Check, Plus } from "lucide-react";
import { memo, useEffect, useState } from "react";
import { Button, Dots } from "@/components/ui";

// Every song in ReedArk (one copy of each, migration 0037): searched by title
// or any line alongside the church's own library (one search box, in
// worship.tsx), and added to the church's library with a tag, not a copy of
// the words.

export interface PublicSong {
  id: string;
  title: string;
  author: string;
  first_line: string;
}

const LIMIT = 40;

/**
 * ReedArk library songs matching the search, after a pause in typing: null
 * until there are two letters to search, and while the first search is out.
 */
export function usePublicSongSearch(query: string): { results: PublicSong[] | null; searching: boolean } {
  const [found, setFound] = useState<{ q: string; songs: PublicSong[] } | null>(null);
  const q = query.trim();

  useEffect(() => {
    if (q.length < 2) return;
    let live = true;
    const t = setTimeout(async () => {
      // Searched on the server: the lyrics are locked away from the browser (migration 0103), and a line
      // of them is what an operator often remembers (api/songs/search). Titles and first lines come back.
      const res = await fetch(`/api/songs/search?q=${encodeURIComponent(q)}`, { cache: "no-store" }).catch(() => null);
      const data = ((await res?.json().catch(() => null)) ?? {}) as { songs?: PublicSong[] };
      if (!live) return;
      setFound({ q, songs: (data.songs ?? []).slice(0, LIMIT) });
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q]);

  if (q.length < 2) return { results: null, searching: false };
  // The last results stay up while the next search runs.
  return { results: found?.songs ?? null, searching: found?.q !== q };
}

/** A ReedArk library song in the results, with its Add button. */
export const PublicSongRow = memo(function PublicSongRow({ song, onCopy }: { song: PublicSong; onCopy: (id: string) => Promise<string | void> }) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function copy() {
    setBusy(true);
    setError(null);
    const problem = await onCopy(song.id);
    setBusy(false);
    if (problem) setError(problem);
    else setDone(true);
  }

  return (
    <li className="flex items-center gap-2 rounded-md px-3 py-2 transition hover:bg-surface-2">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] font-medium">{song.title}</span>
        <span className="block truncate text-xs text-muted">{song.first_line || song.author || " "}</span>
        {error && <span className="block text-xs text-negative-ink">{error}</span>}
      </span>
      {done ? (
        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-accent">
          <Check size={13} /> In your library
        </span>
      ) : (
        <Button size="sm" variant="secondary" className="shrink-0" onClick={() => void copy()} disabled={busy} title="Add to your library">
          {busy ? <Dots /> : <Plus size={13} />} Add
        </Button>
      )}
    </li>
  );
});
