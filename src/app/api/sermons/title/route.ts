import { NextResponse } from "next/server";
import { getSessionUser, supabaseServer } from "@/lib/supabase/server";
import { titleSermon } from "@/lib/live/title-ai";

export const dynamic = "force-dynamic";
export const maxDuration = 40;

// The sermon's title as the preacher announced it, during a service
// (lib/live/sermon-title.ts, lib/live/title-ai.ts).

const clip = (s: unknown, n: number) => (typeof s === "string" ? s.slice(0, n) : "");

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { data: member } = await (await supabaseServer()).from("church_members").select("church_id").eq("user_id", user.id).maybeSingle();
  if (!member) return NextResponse.json({ error: "Only a church's media team can do this." }, { status: 403 });

  const body = (await req.json().catch(() => ({}))) as { text?: unknown; before?: unknown; strong?: unknown };
  const text = clip(body.text, 1500).trim();
  if (!text) return NextResponse.json({ error: "Nothing to read." }, { status: 400 });
  const answer = await titleSermon({ text, before: clip(body.before, 600).trim(), strong: body.strong === true });
  if (!answer.ok) return NextResponse.json({ error: answer.why }, { status: 502 });
  const { title, sure, why } = answer.result;
  return NextResponse.json({ title, sure, why });
}
