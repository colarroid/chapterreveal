import { NextResponse } from "next/server";
import { getSessionUser, supabaseServer } from "@/lib/supabase/server";
import { findParaphrase } from "@/lib/live/paraphrase";

export const dynamic = "force-dynamic";
export const maxDuration = 25;

// A verse put in the preacher's own words, during a service (lib/live/paraphrase.ts).

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { data: member } = await (await supabaseServer()).from("church_members").select("church_id").eq("user_id", user.id).maybeSingle();
  if (!member) return NextResponse.json({ error: "Only a church's media team can do this." }, { status: 403 });

  const body = (await req.json().catch(() => ({}))) as { heard?: unknown };
  const heard = typeof body.heard === "string" ? body.heard.slice(0, 800).trim() : "";
  if (heard.split(/\s+/).length < 4) return NextResponse.json({ error: "Nothing to read." }, { status: 400 });
  const answer = await findParaphrase(heard);
  if (!answer.ok) return NextResponse.json({ error: answer.why }, { status: 502 });
  return NextResponse.json({ ref: answer.ref });
}
