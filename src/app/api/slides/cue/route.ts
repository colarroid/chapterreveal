import { NextResponse } from "next/server";
import { guessSlide } from "@/lib/live/slide-cue";
import { supabaseServer } from "@/lib/supabase/server";
import { churchMember } from "../member";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

// During a service: which of the church's slides is about to go up, guessed
// from the last words heard and kept to be graded (lib/live/slide-cue.ts,
// migration 0097). Nothing comes back to show: the operator sees nothing of
// it until the guesses are good enough to act on.

const MOST_HEARD = 2000;
const UUID = /^[0-9a-f-]{36}$/i;

export async function POST(req: Request) {
  const member = await churchMember();
  if (member instanceof NextResponse) return member;
  const body = (await req.json().catch(() => ({}))) as { heard?: unknown; serviceId?: unknown; onAir?: unknown };
  const heard = typeof body.heard === "string" ? body.heard.slice(-MOST_HEARD).trim() : "";
  const serviceId = typeof body.serviceId === "string" && UUID.test(body.serviceId) ? body.serviceId : null;
  const onAir = typeof body.onAir === "string" && UUID.test(body.onAir) ? body.onAir : null;
  if (!heard || !serviceId) return NextResponse.json({ slides: 0, guessed: false });
  const answer = await guessSlide(await supabaseServer(), { churchId: member.churchId, serviceId, heard, onAir });
  if (!answer.ok) return NextResponse.json({ error: answer.why }, { status: 502 });
  return NextResponse.json({ slides: answer.slides, guessed: answer.guessed });
}
