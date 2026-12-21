import { NextResponse } from "next/server";
import { getSessionUser, supabaseServer } from "@/lib/supabase/server";
import { bibleQuestion } from "@/lib/live/bible-question";
import { answerQuestion } from "@/lib/live/question-ai";

export const dynamic = "force-dynamic";
export const maxDuration = 25;

// The Bible's answer to a question asked in the sermon, for the operator (lib/live/question-ai.ts).

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { data: member } = await (await supabaseServer()).from("church_members").select("church_id").eq("user_id", user.id).maybeSingle();
  if (!member) return NextResponse.json({ error: "Only a church's media team can do this." }, { status: 403 });

  const body = (await req.json().catch(() => ({}))) as { heard?: unknown; before?: unknown };
  // Picked out here as well: only a question like these is ever paid for.
  const question = typeof body.heard === "string" ? bibleQuestion(body.heard.slice(0, 600)) : null;
  if (!question) return NextResponse.json({ error: "No question to answer." }, { status: 400 });
  const got = await answerQuestion(question, typeof body.before === "string" ? body.before.slice(-1800) : "");
  if (!got.ok) return NextResponse.json({ error: got.why }, { status: 502 });
  return NextResponse.json({ found: got.found });
}
