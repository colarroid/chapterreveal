import { NextResponse } from "next/server";
import { getSessionUser, supabaseServer } from "@/lib/supabase/server";
import { askedIn, saysEnough } from "@/lib/live/bible-question";
import { answerQuestion } from "@/lib/live/question-ai";

export const dynamic = "force-dynamic";
export const maxDuration = 25;

// The answer to a question of fact in the sermon, for the operator (lib/live/question-ai.ts).

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { data: member } = await (await supabaseServer()).from("church_members").select("church_id").eq("user_id", user.id).maybeSingle();
  if (!member) return NextResponse.json({ error: "Only a church's media team can do this." }, { status: 403 });

  const body = (await req.json().catch(() => ({}))) as { heard?: unknown; before?: unknown };
  // Picked out here as well: only a question like these is ever paid for.
  const heard = typeof body.heard === "string" ? body.heard.slice(0, 600) : "";
  const before = typeof body.before === "string" ? body.before.slice(-1200) : "";
  if (!askedIn(heard, before) || !saysEnough(heard)) return NextResponse.json({ error: "No question to answer." }, { status: 400 });
  const got = await answerQuestion(heard, before);
  if (!got.ok) return NextResponse.json({ error: got.why }, { status: 502 });
  return NextResponse.json({ found: got.found });
}
