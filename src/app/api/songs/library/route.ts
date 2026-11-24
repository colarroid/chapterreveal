import { NextResponse } from "next/server";
import { allowed, churchKey, seal, sealedResponse, staffOnly } from "@/lib/library/server";
import { fromTag, TAG_COLUMNS, type FullSong, type TagRow } from "@/lib/songs/full-song";

export const dynamic = "force-dynamic";

// Every song's words for the worship console (detection listens for any
// song): ReedArk's library, with this church's own version where it has
// one. For a church's admins and operators only, encrypted with the
// church's key (lib/library/server): the lyrics are nowhere else to be had
// in bulk, not even from the database (migration 0103).
const PAGE = 1000;

async function allPages<T>(page: (from: number) => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from);
    if (error) throw error;
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

export async function GET() {
  const s = await staffOnly();
  if (s instanceof NextResponse) return s;
  const refused = await allowed(s, "songs", "library");
  if (refused) return refused;
  try {
    const [tags, library] = await Promise.all([
      allPages<TagRow>((from) => s.admin.from("church_songs").select(TAG_COLUMNS).eq("church_id", s.churchId).order("song_id").range(from, from + PAGE - 1)),
      allPages<Omit<FullSong, "edited" | "inLibrary">>((from) => s.admin.from("songs").select("id, title, author, copyright, ccli_number, slides").or(`church_id.is.null,church_id.eq.${s.churchId}`).order("id").range(from, from + PAGE - 1)),
    ]);
    // The church's songs as it has them; every other song as the library has it.
    const out = new Map<string, FullSong>();
    for (const song of library) out.set(song.id, { ...song, inLibrary: false });
    for (const t of tags) {
      const song = fromTag(t);
      if (song) out.set(song.id, song);
    }
    const songs = [...out.values()].sort((a, b) => a.title.localeCompare(b.title));
    return sealedResponse(seal(JSON.stringify(songs), await churchKey(s)));
  } catch {
    return NextResponse.json({ error: "Could not load the songs." }, { status: 500 });
  }
}
