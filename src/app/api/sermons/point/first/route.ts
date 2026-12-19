import { NextResponse } from "next/server";
import { getSessionUser, supabaseServer } from "@/lib/supabase/server";
import { findFirstPoint } from "@/lib/live/point-title";

export const dynamic = "force-dynamic";
export const maxDuration = 40;

// The first point of a sermon numbered from two, found in what came before
// (lib/live/point-title.ts findFirstPoint). During a service, once a set.

const clip = (s: unknown, n: number) => (typeof s === "string" ? s.slice(0, n) : "");

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { data: member } = await (await supabaseServer()).from("church_members").select("church_id").eq("user_id", user.id).maybeSingle();
  if (!member) return NextResponse.json({ error: "Only a church's media team can do this." }, { status: 403 });

  const body = (await req.json().catch(() => ({}))) as { label?: unknown; second?: unknown; before?: unknown };
  const label = clip(body.label, 40).trim();
  const second = clip(body.second, 1500).trim();
  const before = clip(body.before, 3600).trim();
  if (!label || !second || before.split(/\s+/).length < 40) return NextResponse.json({ error: "Nothing to read." }, { status: 400 });
  const answer = await findFirstPoint({ label, second, before });
  if (!answer.ok) return NextResponse.json({ error: answer.why }, { status: 502 });
  return NextResponse.json({ title: answer.title });
}
