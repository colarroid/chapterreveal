import { NextResponse } from "next/server";
import { pickCue } from "@/lib/live/slide-cue";
import { supabaseServer } from "@/lib/supabase/server";
import { churchMember } from "../member";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

// During a service: whether one of the church's slide cues is starting now
// (lib/slides/cues.ts). The Slides console sends the last words heard and the
// cues it may use now (not the one on screen, not one just offered); the cues
// themselves are read here, the church's own.

const MOST_HEARD = 2000;

export async function POST(req: Request) {
  const member = await churchMember();
  if (member instanceof NextResponse) return member;
  const body = (await req.json().catch(() => ({}))) as { heard?: unknown; cues?: unknown };
  const heard = typeof body.heard === "string" ? body.heard.slice(-MOST_HEARD).trim() : "";
  const wanted = Array.isArray(body.cues) ? body.cues.filter((c): c is string => typeof c === "string").slice(0, 50) : [];
  if (!heard || !wanted.length) return NextResponse.json({ cue: null, sure: false, why: "nothing to match" });

  const { data, error } = await (await supabaseServer())
    .from("slide_cues")
    .select("id, what, slides(title)")
    .eq("church_id", member.churchId)
    .eq("enabled", true)
    .in("id", wanted);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const moments = (data ?? []).map((c) => {
    const slide = c.slides as { title?: string } | { title?: string }[] | null;
    const title = (Array.isArray(slide) ? slide[0]?.title : slide?.title) ?? "";
    return { id: c.id as string, what: c.what as string, slide: title };
  });
  const answer = await pickCue(heard, moments);
  if (!answer.ok) return NextResponse.json({ error: answer.why }, { status: 502 });
  return NextResponse.json({ cue: answer.cue, sure: answer.sure, why: answer.why });
}
