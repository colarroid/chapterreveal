// The song list and the slides a console opens with, read with whichever
// Supabase client is at hand: the server's when the console's page loads,
// the browser's when that didn't work (workspace.tsx loads them again from
// the browser, quietly, instead of showing an error).

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Plan } from "@/lib/plans";
import type { SavedSlide, SlideDeck } from "./slides/saved-slides";
import type { Setlist } from "./songs/setlist";
import type { LibrarySong } from "./songs/worship";

export type SongsList = { library: LibrarySong[]; setlists: Setlist[] };
export type SlidesList = { plan: Plan; initial: SavedSlide[]; decks: SlideDeck[] };

const PAGE = 1000; // Supabase returns at most this many rows per request.

/** The church's song list and setlists, with the server's or the browser's client. Throws when it can't. */
export async function querySongs(supabase: SupabaseClient, churchId: string): Promise<SongsList> {
  // Setlists load alongside the songs (none yet, or before migration 0009, is fine).
  // (Promise.resolve starts the request now; a bare query waits to be awaited.)
  const setlistsQuery = Promise.resolve(
    supabase.from("setlists").select("id, name, song_ids").eq("church_id", churchId).order("updated_at", { ascending: false }).limit(30),
  );
  // Titles only: the library songs the church is tagged on, its own version
  // where it has one (the ReedArk library is searched separately), with each
  // one's first line, never its words (migration 0102: those reach only the
  // console, encrypted). The first page also says how many there are; the
  // rest come at once.
  const page = (p: number, count = false) =>
    Promise.resolve(
      supabase
        .rpc("church_song_list", { p_church: churchId }, count ? { count: "exact" } : undefined)
        .range(p * PAGE, p * PAGE + PAGE - 1),
    );
  const first = await page(0, true);
  const rest = await Promise.all(Array.from({ length: Math.max(0, Math.ceil((first.count ?? 0) / PAGE) - 1) }, (_, i) => page(i + 1)));
  const library: LibrarySong[] = [];
  type Row = { song_id: string; title: string; author: string; first_line: string | null; edited: boolean; added_at?: string | null };
  for (const { data, error } of [first, ...rest]) {
    if (error) throw new Error(`Could not load songs: ${(error as { message?: string }).message}`);
    for (const r of (data ?? []) as unknown as Row[]) {
      library.push({ id: r.song_id, title: r.title, author: r.author, firstLine: r.first_line ?? "", edited: r.edited, addedAt: r.added_at ?? "" });
    }
  }
  library.sort(newestFirst);
  const { data: setlists } = await setlistsQuery;
  return { library, setlists: (setlists ?? []) as Setlist[] };
}

/**
 * The library's order: the songs added last first, so one just pasted in or
 * added is at the top (it landed mid-way down an A-to-Z list, 2026-12-14);
 * songs added together, and any without a date, A to Z.
 */
export const newestFirst = (a: LibrarySong, b: LibrarySong) => (b.addedAt ?? "").localeCompare(a.addedAt ?? "") || a.title.localeCompare(b.title);

/** The church's slides and presentations, and its plan. Throws when it can't. */
export async function querySlides(supabase: SupabaseClient, churchId: string): Promise<SlidesList> {
  const [{ data, error }, { data: plan }] = await Promise.all([
    supabase.from("slides").select("id, kind, title, body, image_url, images, position, expires_at, deck_id, fit, heading, canvas, updated_at, notes, transition").eq("church_id", churchId).order("position").order("created_at"),
    supabase.rpc("church_plan", { p_church: churchId }),
  ]);
  const { data: decks, error: deckError } = await supabase.from("slide_decks").select("id, name, position, look, every_service").eq("church_id", churchId).order("position").order("created_at");
  const problem = error ?? deckError;
  if (problem) throw new Error(`Could not load slides: ${problem.message}`);
  return { plan: (plan as Plan) === "paid" ? "paid" : "free", initial: (data ?? []) as SavedSlide[], decks: (decks ?? []) as SlideDeck[] };
}
