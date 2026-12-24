import { NextResponse } from "next/server";
import { getSessionUser, supabaseServer } from "@/lib/supabase/server";
import { titlePoint } from "@/lib/live/point-title";

export const dynamic = "force-dynamic";
export const maxDuration = 40;

// The title for a point the preacher numbered out loud, during a service
// (lib/live/point-title.ts).

const clip = (s: unknown, n: number) => (typeof s === "string" ? s.slice(0, n) : "");

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { data: member } = await (await supabaseServer()).from("church_members").select("church_id").eq("user_id", user.id).maybeSingle();
  if (!member) return NextResponse.json({ error: "Only a church's media team can do this." }, { status: 403 });

  const body = (await req.json().catch(() => ({}))) as { label?: unknown; text?: unknown; earlier?: unknown; before?: unknown; verse?: unknown; overview?: unknown; announced?: unknown; question?: unknown; count?: unknown; unnumbered?: unknown };
  const label = clip(body.label, 40).trim();
  const text = clip(body.text, 1500).trim();
  if (!label || !text) return NextResponse.json({ error: "Nothing to read." }, { status: 400 });
  const earlier = Array.isArray(body.earlier) ? body.earlier.slice(-12).map((e) => clip(e, 140)).filter(Boolean) : [];

  const answer = await titlePoint({ label, text, earlier, before: clip(body.before, 2000).trim(), verse: clip(body.verse, 400).trim(), overview: body.overview === true, announced: clip(body.announced, 200).trim(), question: clip(body.question, 200).trim(), count: typeof body.count === "number" ? Math.min(5, Math.max(0, Math.round(body.count))) : undefined, unnumbered: body.unnumbered === true });
  if (!answer.ok) return NextResponse.json({ error: answer.why }, { status: 502 });
  // No title: say why, for the console's row (the operator still gets the point, as heard).
  const { title, sure, why, points, part } = answer.result;
  return NextResponse.json({ title, sure, why, points, ...(part && { part }) });
}
