import { NextResponse } from "next/server";
import { FEW_WORDS, LOOK_BACK_MS, readAnswer, STILL_GOING_PROMPT, stretchOf } from "@/lib/live/still-going";
import { askKimi } from "@/lib/summary/sermon";
import { supabaseServer } from "@/lib/supabase/server";
import { churchMember } from "../../slides/member";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Is the service still going on? Asked by the listening console once a
// service has run an hour, then hourly (lib/live/still-going.ts). Reads the
// last twenty minutes of transcript; next to no words is too little to judge,
// so yes, without the AI; so is a verse or lyrics put up in that time. Any failure answers yes: a service is never stopped
// for an error here.
//
//   { service_id: "…" }  →  { going: boolean, why: string }

export async function POST(req: Request) {
  const member = await churchMember();
  if (member instanceof NextResponse) return member;
  const body = (await req.json().catch(() => ({}))) as { service_id?: unknown };
  if (typeof body.service_id !== "string" || !body.service_id) return NextResponse.json({ error: "Which service?" }, { status: 400 });
  const supabase = await supabaseServer();
  const { data: service } = await supabase.from("services").select("id, ended_at").eq("id", body.service_id).eq("church_id", member.churchId).maybeSingle();
  if (!service || service.ended_at) return NextResponse.json({ going: true, why: "" });
  const since = new Date(Date.now() - LOOK_BACK_MS).toISOString();
  // Someone is putting verses or lyrics up: the service is going on.
  const [verse, song] = await Promise.all([
    supabase.from("verses_shown").select("id").eq("service_id", service.id).gte("shown_at", since).limit(1),
    supabase.from("songs_shown").select("id").eq("service_id", service.id).gte("shown_at", since).limit(1),
  ]);
  if (verse.data?.length || song.data?.length) return NextResponse.json({ going: true, why: "" });
  const { data: rows } = await supabase
    .from("transcript_segments")
    .select("text")
    .eq("service_id", service.id)
    .gte("created_at", since)
    .order("seq", { ascending: true })
    .limit(2000);
  const { text, words } = stretchOf((rows ?? []).map((r) => String(r.text ?? "")));
  // Too little to judge (singing, a quiet offering): goes on. A really quiet room is the silence rule's to end.
  if (words < FEW_WORDS) return NextResponse.json({ going: true, why: "Too little said in the last 20 minutes to tell." });
  const answer = await askKimi(STILL_GOING_PROMPT, text, { timeoutMs: 45_000, think: false });
  if (!answer.ok) return NextResponse.json({ going: true, why: "" });
  return NextResponse.json(readAnswer(answer.json));
}
