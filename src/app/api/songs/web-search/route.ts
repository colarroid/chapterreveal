import { NextResponse } from "next/server";
import { searchSongOnline } from "@/lib/songs/web-search";
import { supabaseServer } from "@/lib/supabase/server";
import { churchMember } from "../../slides/member";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const MOST_CHARS = 200;

// A platform admin can open this address while signed in (?q=song) to run a
// search and read every step. The lyrics themselves stay out of it.
export async function GET(req: Request) {
  const { data: admin } = await (await supabaseServer()).rpc("is_platform_admin");
  if (admin !== true) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const query = new URL(req.url).searchParams.get("q")?.trim().slice(0, MOST_CHARS) ?? "";
  if (query.length < 2) return NextResponse.json({ error: "Add the song: ?q=title" }, { status: 400 });
  const steps: string[] = [];
  const result = await searchSongOnline(query, steps);
  const outcome = "song" in result ? { title: result.song.title, author: result.song.author, lines: result.song.lyrics.split("\n").filter(Boolean).length } : result;
  return NextResponse.json({ query, outcome, steps });
}

// A media team looks up a song their library doesn't have. Each search costs a
// request to Kimi, so it's only ever asked for by pressing the button.
export async function POST(req: Request) {
  const member = await churchMember();
  if (member instanceof NextResponse) return member;
  const body = (await req.json().catch(() => ({}))) as { query?: unknown };
  const query = typeof body.query === "string" ? body.query.trim().slice(0, MOST_CHARS) : "";
  if (query.length < 2) return NextResponse.json({ error: "Type the song's title first." }, { status: 400 });
  const result = await searchSongOnline(query);
  return "song" in result ? NextResponse.json(result.song) : NextResponse.json({ error: result.problem }, { status: 422 });
}
