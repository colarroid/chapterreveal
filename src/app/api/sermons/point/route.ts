import { NextResponse } from "next/server";
import { getSessionUser, supabaseServer } from "@/lib/supabase/server";
import { asHeard } from "@/lib/live/sermon-points";
import { askKimi } from "@/lib/summary/sermon";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

// A point the preacher numbered out loud ("Pillar number three, the renewed
// man on matters of provision"), heard by the console (lib/live/sermon-points.ts):
// the AI turns what was heard into a short title for the screen, or says it
// wasn't a point of the sermon at all. With Auto on, a title the AI is sure of
// goes up by itself; one it had to guess at waits on a card for the operator.

const SYSTEM = `You help a church's media team during a live service. Speech recognition is transcribing the preacher, and it mishears words.
The preacher has just signposted a numbered point of the sermon. "signpost" is how it was numbered (e.g. "Pillar 3"); "heard" is the signpost and the words after it; "earlier_points" are the titles of the points before it; "said_before" is what the preacher said just before the signpost, and "on_screen" the Bible verse on the screen, if any: context, not part of the point.

Write this point's title for the projector screen:
- Use the preacher's own words for the point as he stated it, usually the phrase straight after the signpost, before he starts explaining it. Don't summarise his explanation and don't add ideas.
- Fix words the speech recognition clearly misheard, using the context, the verse and the earlier points (e.g. "the renewed man" in a series on "the renewed mind"; "the mind is the leader or the foreigner" when he meant "forerunner"). Read every word of your title as the congregation will: a word that doesn't make sense there was misheard.
- "doubtful": every word in your title you changed from what was heard, or that may have been misheard (it sounds odd, rare or out of place in a sermon). An empty list only when every word is exactly what was heard and plainly makes sense.
- At most 20 words. Sentence case: a capital only for the first word, names, and words for God. No full stop at the end. Don't repeat the signpost or number in the title.
- If these words aren't the preacher stating a numbered point of the sermon (an aside such as "number one, your father knows", an announcement, the offering), say it isn't a point.
- "sure": true only when the preacher clearly stated the whole point in the words heard and your title keeps his wording. false when the words are cut off or stop mid-phrase (e.g. "you should give one tenth of your"), garbled, or you had to guess or fill in what he meant. The title goes on the church's screen by itself only when sure, so be strict.
- Never end a title mid-phrase. If the words heard stop before the point is finished, write what was said and set "sure" to false.

Answer in JSON only: {"point": true, "title": "...", "sure": true, "doubtful": []} or {"point": false}.`;

/** The longest title that goes up by itself. */
const MAX_WORDS = 20;

/** A title ending on one of these stopped mid-phrase. */
const DANGLING = /\b(?:of|your|my|our|his|her|their|the|a|an|to|and|or|but|for|in|on|with|by|from|at|as|that|is|are|be|will|should|shall|must|can)$/i;

const clip = (s: unknown, n: number) => (typeof s === "string" ? s.slice(0, n) : "");

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { data: member } = await (await supabaseServer()).from("church_members").select("church_id").eq("user_id", user.id).maybeSingle();
  if (!member) return NextResponse.json({ error: "Only a church's media team can do this." }, { status: 403 });

  const body = (await req.json().catch(() => ({}))) as { label?: unknown; text?: unknown; earlier?: unknown; before?: unknown; verse?: unknown };
  const label = clip(body.label, 40).trim();
  const text = clip(body.text, 1500).trim();
  if (!label || !text) return NextResponse.json({ error: "Nothing to read." }, { status: 400 });
  const earlier = Array.isArray(body.earlier) ? body.earlier.slice(-12).map((e) => clip(e, 140)).filter(Boolean) : [];

  const before = clip(body.before, 600).trim();
  const verse = clip(body.verse, 400).trim();
  const answer = await askKimi(
    SYSTEM,
    JSON.stringify({ signpost: label, heard: text, earlier_points: earlier, ...(before && { said_before: before }), ...(verse && { on_screen: verse }) }),
    { timeoutMs: 9000, think: false },
  );
  if (!answer.ok) return NextResponse.json({ error: answer.why }, { status: 502 });
  const reply = answer.json as { point?: unknown; title?: unknown; sure?: unknown; doubtful?: unknown } | null;
  const title = reply?.point === true && typeof reply.title === "string" ? reply.title.trim().replace(/[.。]+$/, "").slice(0, 90) : "";
  // Short enough for the screen too: past 20 words it's usually the
  // explanation, not the point; one ending on "of", "your" or "the" was cut
  // off mid-phrase. (At 10 and 16 words, points said in full sentences waited.)
  //
  // And every word as heard: a word the AI changed, or thought might be
  // misheard, waits for the operator. On 2026-11-15 "the mind is the leader
  // or the foreigner" (forerunner) went up by itself, and the church laughed.
  const doubtful = Array.isArray(reply?.doubtful) ? reply.doubtful.filter((w) => typeof w === "string" && w.trim()) : [];
  const sure = !!title && reply?.sure === true && doubtful.length === 0 && title.split(/\s+/).length <= MAX_WORDS && !DANGLING.test(title) && asHeard(title, text);
  // No title: say why, for the console's row (the operator still gets the point, as heard).
  const why = title ? undefined : reply?.point === false ? "not-a-point" : "no-title";
  return NextResponse.json({ title: title || null, sure, why });
}
