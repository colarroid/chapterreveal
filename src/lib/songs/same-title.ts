import type { SupabaseClient } from "@supabase/supabase-js";
import { words } from "./matcher";

// Before a church adds a song (or renames one): is a song with this title in
// the ReedArk library already? Two songs under one name confuse search and the
// operator, so the console asks for a different title or the artiste. One by
// a different artiste is a different song, and fine. The admin site checks
// the same way, and its duplicate scan finds copies whatever their titles.

const key = (text: string) => words(text).join(" ");

/** The library songs this one can't share a title with. */
export function clashes<T extends { title: string; author: string }>(library: T[], title: string, author: string): T[] {
  const k = key(title);
  const by = key(author);
  if (!k) return [];
  return library.filter((s) => key(s.title) === k && (!by || !key(s.author) || key(s.author) === by));
}

/** The message asking for a change, or null when the title is free. `except`: the song being edited. */
export async function titleTaken(supabase: SupabaseClient, title: string, author: string, except?: string): Promise<string | null> {
  const w = words(title);
  if (!w.length) return null;
  // Candidates by their words in order ("thank you, Lord!" → %thank%you%lord%), then compared exactly.
  const pattern = `%${w.map((x) => x.replace(/[\\%_]/g, (c) => `\\${c}`)).join("%")}%`;
  const { data, error } = await supabase.from("songs").select("id, title, author").is("church_id", null).ilike("title", pattern).limit(50);
  if (error || !data) return null;
  const taken = clashes(
    (data as { id: string; title: string; author: string | null }[]).filter((s) => s.id !== except).map((s) => ({ ...s, author: s.author ?? "" })),
    title,
    author,
  );
  if (!taken.length) return null;
  const by = taken[0].author ? ` by ${taken[0].author}` : "";
  return `"${taken[0].title}"${by} is already in the ReedArk library. If it's the same song, search for it and add that one. If it's a different song, add its artiste or change the title, for example "${title.trim()} (artiste's name)".`;
}
