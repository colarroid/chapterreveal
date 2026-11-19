import { NextResponse } from "next/server";
import { getSessionUser, supabaseServer } from "@/lib/supabase/server";
import { verifyVerse } from "@/lib/live/verify";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

// The AI's second look at a Likely verse, during a service (lib/live/verify.ts).

const clip = (s: unknown, n: number) => (typeof s === "string" ? s.slice(0, n).trim() : "");

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { data: member } = await (await supabaseServer()).from("church_members").select("church_id").eq("user_id", user.id).maybeSingle();
  if (!member) return NextResponse.json({ error: "Only a church's media team can do this." }, { status: 403 });
  const body = (await req.json().catch(() => ({}))) as { heard?: unknown; ref?: unknown; text?: unknown };
  const heard = clip(body.heard, 800);
  const ref = clip(body.ref, 60);
  const text = clip(body.text, 700);
  if (!heard || !ref || !text) return NextResponse.json({ error: "Nothing to check." }, { status: 400 });
  const answer = await verifyVerse({ heard, ref, text });
  if (!answer.ok) return NextResponse.json({ error: answer.why }, { status: 502 });
  return NextResponse.json({ yes: answer.yes });
}
