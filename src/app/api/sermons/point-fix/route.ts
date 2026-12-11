import { NextResponse } from "next/server";
import { fixPointTitle } from "@/lib/live/point-title";
import { getSessionUser, supabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// A point on the screen, and a line the preacher said just after it: the
// corrected title if he put its wording right, else null
// (lib/live/point-title.ts fixPointTitle, asked by the console only for lines
// that repeat the point: lib/live/point-fix.ts).
//
//   { title, line, before }  →  { title: string | null }

const clip = (s: unknown, n: number) => (typeof s === "string" ? s.slice(0, n).trim() : "");

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { data: member } = await (await supabaseServer()).from("church_members").select("church_id").eq("user_id", user.id).maybeSingle();
  if (!member) return NextResponse.json({ error: "Only a church's media team can do this." }, { status: 403 });
  const body = (await req.json().catch(() => ({}))) as { title?: unknown; line?: unknown; before?: unknown };
  const title = clip(body.title, 200);
  const line = clip(body.line, 600);
  if (!title || !line) return NextResponse.json({ error: "Nothing to read." }, { status: 400 });
  const answer = await fixPointTitle({ title, line, before: clip(body.before, 600) });
  if (!answer.ok) return NextResponse.json({ title: null });
  return NextResponse.json({ title: answer.title });
}
