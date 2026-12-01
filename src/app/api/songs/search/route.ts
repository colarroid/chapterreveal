import { NextResponse } from "next/server";
import { staffOnly } from "@/lib/library/server";

export const dynamic = "force-dynamic";

// The ReedArk library searched by title or by any line of its lyrics, for
// the Song Lyrics console's search box. The lyrics are locked away from the
// browser (migration 0103), so they're matched here, and only what a result
// row shows comes back: the title, author and first line, at most 40.
const LIMIT = 40;

export async function GET(req: Request) {
  const s = await staffOnly();
  if (s instanceof NextResponse) return s;
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 100);
  if (q.length < 2) return NextResponse.json({ songs: [] });
  const escape = (t: string) => t.replace(/[\\%_]/g, (c) => `\\${c}`);
  // The words column (migration 0038) holds the lyrics in lower case without punctuation; the query is folded the same way.
  const folded = q.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const base = () => s.admin.from("songs").select("id, title, author, first_line").is("church_id", null).order("title").limit(LIMIT);
  const [byTitle, byWords] = await Promise.all([base().ilike("title", `%${escape(q)}%`), folded.length >= 2 ? base().ilike("words", `%${escape(folded)}%`) : Promise.resolve({ data: [], error: null })]);
  if (byTitle.error && byWords.error) return NextResponse.json({ error: "Couldn't search the library." }, { status: 500 });
  const seen = new Map<string, { id: string; title: string; author: string; first_line: string }>();
  for (const r of [...(byTitle.data ?? []), ...(byWords.data ?? [])]) if (!seen.has(r.id)) seen.set(r.id, r);
  return NextResponse.json({ songs: [...seen.values()].slice(0, LIMIT) }, { headers: { "Cache-Control": "private, no-store" } });
}
