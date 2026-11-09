import { NextResponse } from "next/server";
import { getSessionUser, supabaseServer } from "@/lib/supabase/server";
import { askKimi } from "@/lib/summary/sermon";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

// A point the preacher numbered out loud ("Pillar number three, the renewed
// man on matters of provision"), heard by the console (lib/live/sermon-points.ts):
// the AI turns what was heard into a short title for the screen, or says it
// wasn't a point of the sermon at all. With Auto on, a title the AI is sure of
// goes up by itself; one it had to guess at waits on a card for the operator.

const SYSTEM = `You help a church's media team during a live service. Speech recognition is transcribing the preacher, and it mishears words.
The preacher has just signposted a numbered point of the sermon. "signpost" is how it was numbered (e.g. "Pillar 3"); "heard" is the signpost and the words after it; "earlier_points" are the titles of the points before it.

Write this point's title for the projector screen:
- Use the preacher's own words for the point as he stated it, usually the phrase straight after the signpost, before he starts explaining it. Don't summarise his explanation and don't add ideas.
- Fix words the speech recognition clearly misheard, using the context and the earlier points (e.g. "the renewed man" in a series on "the renewed mind").
- At most 10 words. Sentence case: a capital only for the first word, names, and words for God. No full stop at the end. Don't repeat the signpost or number in the title.
- If these words aren't the preacher stating a numbered point of the sermon (an aside such as "number one, your father knows", an announcement, the offering), say it isn't a point.
- "sure": true only when the preacher clearly stated the point in the words heard and your title keeps his wording. false when the words are cut off, garbled, or you had to guess or fill in what he meant. The title goes on the church's screen by itself only when sure, so be strict.

Answer in JSON only: {"point": true, "title": "...", "sure": true} or {"point": false}.`;

const clip = (s: unknown, n: number) => (typeof s === "string" ? s.slice(0, n) : "");

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { data: member } = await (await supabaseServer()).from("church_members").select("church_id").eq("user_id", user.id).maybeSingle();
  if (!member) return NextResponse.json({ error: "Only a church's media team can do this." }, { status: 403 });

  const body = (await req.json().catch(() => ({}))) as { label?: unknown; text?: unknown; earlier?: unknown };
  const label = clip(body.label, 40).trim();
  const text = clip(body.text, 1500).trim();
  if (!label || !text) return NextResponse.json({ error: "Nothing to read." }, { status: 400 });
  const earlier = Array.isArray(body.earlier) ? body.earlier.slice(-12).map((e) => clip(e, 140)).filter(Boolean) : [];

  const answer = await askKimi(SYSTEM, JSON.stringify({ signpost: label, heard: text, earlier_points: earlier }), { timeoutMs: 9000, think: false });
  if (!answer.ok) return NextResponse.json({ error: answer.why }, { status: 502 });
  const reply = answer.json as { point?: unknown; title?: unknown; sure?: unknown } | null;
  const title = reply?.point === true && typeof reply.title === "string" ? reply.title.trim().replace(/[.。]+$/, "").slice(0, 90) : "";
  // Short and plainly worded too: a long title is usually the explanation, not the point.
  const sure = !!title && reply?.sure === true && title.split(/\s+/).length <= 10;
  return NextResponse.json({ title: title || null, sure });
}
