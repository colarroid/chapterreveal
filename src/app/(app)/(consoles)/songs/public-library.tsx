"use client";

import { Check, LoaderCircle, Plus } from "lucide-react";
import { memo, useEffect, useState } from "react";
import { Button } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";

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
      const escape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
      const pattern = `%${escape(q)}%`;
      // The words column (migration 0038) holds the lyrics in lower case
      // without punctuation, indexed for this search; the query is folded
      // the same way. Before that migration runs, the plain lyrics.
      const folded = q.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
      const base = () => supabaseBrowser().from("songs").select("id, title, author, first_line").is("church_id", null).order("title").limit(LIMIT);
      const [byTitle, indexed] = await Promise.all([base().ilike("title", pattern), base().ilike("words", `%${escape(folded)}%`)]);
      const byWords = indexed.error ? await base().ilike("body", pattern) : indexed;
      if (!live) return;
      const seen = new Map<string, PublicSong>();
      for (const r of [...(byTitle.data ?? []), ...(byWords.data ?? [])] as PublicSong[]) if (!seen.has(r.id)) seen.set(r.id, r);
      setFound({ q, songs: [...seen.values()].slice(0, LIMIT) });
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
        <span className="block truncate text-[15px] font-semibold">{song.title}</span>
        <span className="block truncate text-xs text-muted">{song.first_line || song.author || " "}</span>
        {error && <span className="block text-xs text-negative">{error}</span>}
      </span>
      {done ? (
        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-accent">
          <Check size={13} /> In your library
        </span>
      ) : (
        <Button size="sm" variant="secondary" className="shrink-0" onClick={() => void copy()} disabled={busy} title="Add to your library">
          {busy ? <LoaderCircle size={13} className="animate-spin" /> : <Plus size={13} />} Add
        </Button>
      )}
    </li>
  );
});
