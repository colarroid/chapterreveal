import "server-only";
import { askKimi, askKimiRetry } from "@/lib/summary/sermon";
import { BOOKS } from "@/lib/scripture/books";
import { acceptFix } from "./point-fix";
import { asHeard, calledToPray, cutShort, saidAfterIs, withoutLeadIn } from "./sermon-points";

/** A Bible book's spoken name with a number after it: a reference, not a point ("First Corinthians ten ten"). */
const REFERENCE = new RegExp(`\\b(?:${BOOKS.filter((b) => !b.commonWord).flatMap((b) => b.spoken).join("|")})s?\\s+(?:chapter\\s+)?(?:\\d|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)`, "i");
/** The title is mostly a scripture reference: at New Heritage a point went for its title on "Number five, First Corinthians ten ten." (the point, "greed and covetousness", came after). */
export const isReference = (title: string) => REFERENCE.test(title) && title.split(/\s+/).length <= 7;

// A point the preacher numbered out loud ("Pillar number three, the renewed
// man on matters of provision"), heard by the console (sermon-points.ts): the
// AI turns what was heard into a short title for the screen, or says it
// wasn't a point of the sermon at all. With Auto on, a title it's sure of
// goes up by itself; one it had to guess at waits on a card for the operator.
// Used by api/sermons/point during a service, and by the replay of past
// services (api/sermons/point/replay) to check how titles would have gone.

/** A point stated plainly is short: past this it may be his explanation. */
const PLAIN_WORDS = 8;

const SYSTEM = `You help a church's media team during a live service. Speech recognition is transcribing the preacher, and it mishears words.
The preacher has just signposted a numbered point of the sermon. "signpost" is how it was numbered (e.g. "Pillar 3"); "heard" is the signpost and the words after it; "earlier_points" are the titles of the points before it; "said_before" is what was said in the two minutes or so before the signpost, and "on_screen" the Bible verse on the screen, if any: context, not part of the point.

First decide which part of the service this is, from "said_before" and "heard": "sermon" (the preacher teaching his message), "testimony" (someone telling what God did for them, or reading testimonies out), "offering" (tithes, offerings, seeds, giving), "prayer" (praying, prayer points, decrees and declarations over the people: "Number two, you are going to end this year gloriously"), "announcements", "altar_call", or "other" (worship, a video, the media team…). Praying, declaring or telling the people what to pray straight after a point doesn't make it a prayer: many preachers state each point of the message and pray it at once ("Number two thing you must do: ask God for a clean heart", "Number six, we are going to travel with the principle of faith. Say, Lord…"). When "list_announced" is given, or "earlier_points" are points of the same list, it is the sermon unless the words are plainly the offering, a testimony or an announcement. Only in the sermon can it be a sermon point: in any other part it isn't one, however it was numbered ("Number one, my door was locked…" in a testimony; "Number one, the end of year sacrifice is…" in the offering).

Write this point's title for the projector screen:
- Use the preacher's own words for the point as he stated it, usually the phrase straight after the signpost, before he starts explaining it. Don't summarise his explanation and don't add ideas.
- Fix words the speech recognition clearly misheard, using the context, the verse and the earlier points (e.g. "the renewed man" in a series on "the renewed mind"; "the mind is the leader or the foreigner" when he meant "forerunner"). Read every word of your title as the congregation will: a word that doesn't make sense there was misheard.
- "doubtful": every word in your title you changed from what was heard, or that may have been misheard (it sounds odd, rare or out of place in a sermon). An empty list only when every word is exactly what was heard and plainly makes sense.
- Short, as a sermon slide is: the few words that state the point, usually 3 to 8 and never more than 12 ("The mind is the forerunner of your actions", not the sentence he said it in). Leave out "you need to know that", "is that", "the first thing", and his explanation. Sentence case: a capital only for the first word, names, and words for God. No full stop at the end. Don't repeat the signpost or number in the title.
- If these words aren't the preacher stating a numbered point of the sermon (an aside such as "number one, your father knows", an announcement, the offering), say it isn't a point.
- "sure": true only when the preacher clearly stated the whole point in the words heard and your title keeps his wording. false when the words are cut off or stop mid-phrase (e.g. "you should give one tenth of your"), garbled, or you had to guess or fill in what he meant. The title goes on the church's screen by itself only when sure, so be strict.
- Never end a title mid-phrase. If the words heard stop before the point is finished, write what was said and set "sure" to false.

- "list_announced", when given, is how the preacher announced the list this point belongs to (e.g. "There are five prophetic seasons that have been opened to the body of Christ"). Keep the list's titles parallel and in his terms ("A season of the harvest", "A season of abundance of grace").
- "question_before", when given, is a question he asked just before ("So why is thanksgiving important?"). The point is his answer: title the answer, never the question.

- When "run_through" is true, the preacher named this point and the next ones in one breath ("The first one is putting Jesus first. Second one is carrying your cross and the last one is ready to sacrifice"). Then also give "points": every point he named there, in order, the first one included, each a title in his words by the rules above (e.g. ["Putting Jesus first", "Carrying your cross", "Ready to sacrifice"]). "doubtful" and "sure" then cover them all. When "points_named" is given, he named exactly that many: give exactly that many, and none of his explanation as a point.

Answer in JSON only: {"part": "sermon", "point": true, "title": "...", "sure": true, "doubtful": []} (with "points": [...] for a run-through) or {"part": "...", "point": false}.`;

/** Added for a point made without a number (unnumbered-point.ts). */
const UNNUMBERED = `

This time the preacher did not number his point: he led into it with words like "I want to make a point, and that point is…" or "my point is…". Read "numbered point" above as "point": having no number is no reason to say it isn't one. It is a point when he states a lesson for the hearers; it isn't when he is only clearing up what he just said, or talking to the media team.`;

/**
 * The longest title that goes up by itself. Hope Nation's first point on
 * 2026-11-15 was far too long for the screen: titles now aim for 3 to 8 words.
 */
const MAX_WORDS = 12;

/** How long the AI has to title a point, each try. */
const TITLE_TIMEOUT_MS = 15_000;
/** All tries together: a point shown later than this has been left behind. */
export const ASK_WITHIN_MS = 25_000;

/** A title ending on one of these stopped mid-phrase. */
const DANGLING = /\b(?:of|your|my|our|his|her|their|the|a|an|to|and|or|but|for|in|on|with|by|from|at|as|that|is|are|be|will|should|shall|must|can)$/i;

export interface PointTitle {
  title: string | null;
  sure: boolean;
  /** No title: "not-a-point" or "no-title". */
  why?: string;
  /** A title that isn't sure: what held it back, for the replay. */
  held?: string;
  /** A run-through: every point named, in order, the first one included. */
  points?: string[];
  /** Not a point because it was said outside the sermon: the part the AI heard ("testimony", "offering"…). */
  part?: string;
}

export async function titlePoint(input: {
  label: string;
  text: string;
  earlier: string[];
  before?: string;
  verse?: string;
  overview?: boolean;
  /** Points said together (sermon-points.ts GROUP_MAX): how many were named, so the AI gives exactly that many. */
  count?: number;
  announced?: string;
  question?: string;
  /** Made without a number ("I want to make a point, and that point is…"). */
  unnumbered?: boolean;
}): Promise<{ ok: true; result: PointTitle } | { ok: false; why: string }> {
  const { label, text, earlier, before, verse, overview, announced, question, count, unnumbered } = input;
  // Asked again if it fails, within the time a point is still worth showing (askKimiRetry).
  const answer = await askKimiRetry(
    unnumbered ? SYSTEM + UNNUMBERED : SYSTEM,
    JSON.stringify({ signpost: label, heard: text, earlier_points: earlier, ...(before && { said_before: before }), ...(verse && { on_screen: verse }), ...(overview && { run_through: true }), ...(overview && count && count >= 2 && { points_named: count }), ...(announced && { list_announced: announced }), ...(question && { question_before: question }) }),
    // 15 s a try: at Habitat (2026-11-18) 9 s wasn't enough and the point went untitled.
    { timeoutMs: TITLE_TIMEOUT_MS, withinMs: ASK_WITHIN_MS },
  );
  if (!answer.ok) return { ok: false, why: answer.why };
  const reply = answer.json as { part?: unknown; point?: unknown; title?: unknown; sure?: unknown; doubtful?: unknown; points?: unknown } | null;
  // Said outside the sermon (a testimony, the offering…): not its point, whatever else the AI said. "Other"
  // (worship, a video…) is a guess too vague to lose a point by: it waits on a card. ("The third is rest. Rest is a
  // weapon": Phaneroo's third point went as "other" in the AI test, 2026-12-15.)
  const part = typeof reply?.part === "string" ? reply.part.trim().toLowerCase() : "";
  if (part && part !== "sermon" && part !== "other") return { ok: true, result: { title: null, sure: false, why: "not-a-point", part } };
  // Listing points, the AI often leaves "title" out: the first point is the title.
  const firstOf = overview && Array.isArray(reply?.points) && typeof reply.points[0] === "string" ? reply.points[0] : null;
  const rawTitle = typeof reply?.title === "string" && reply.title.trim() ? reply.title : firstOf;
  const title = reply?.point === true && rawTitle ? withoutLeadIn(rawTitle.trim().replace(/[.。]+$/, "")).slice(0, 90) : "";
  if (!title) return { ok: true, result: { title: null, sure: false, why: reply?.point === false ? "not-a-point" : "no-title" } };
  // Short enough for the screen too: past 12 words it's usually the
  // explanation, not the point; one ending on "of", "your" or "the" was cut
  // off mid-phrase. (At 10 and 16 words, points said in full sentences waited.)
  //
  // And every word as heard: a word the AI changed, or thought might be
  // misheard, waits for the operator. On 2026-11-15 Hope Nation's first point
  // was heard as "the mind is the leader or the foreigner" (forerunner).
  const doubtful = Array.isArray(reply?.doubtful) ? reply.doubtful.filter((w): w is string => typeof w === "string" && !!w.trim()) : [];
  // A run-through: two or more points, each held to the same rules as a title.
  const points = overview && Array.isArray(reply?.points) ? reply.points.filter((t): t is string => typeof t === "string" && !!t.trim()).map((t) => withoutLeadIn(t.trim().replace(/[.。]+$/, "")).slice(0, 90)).slice(0, count && count >= 2 ? count : 8) : [];
  const all = points.length >= 2 ? points : [title];
  // Not sure, but stated plainly after "the first one is…", word for word, short and whole: it goes up.
  const plain = !doubtful.length && all.length === 1 && title.split(/\s+/).length <= PLAIN_WORDS && !DANGLING.test(title) && saidAfterIs(title, text);
  const held =
    part === "other"
      ? "AI not sure it's the sermon"
      : calledToPray(text, before)
      ? "called to pray"
      : all.some(isReference)
      ? "a scripture reference"
      : reply?.sure !== true && !plain
        ? "AI not sure"
      : doubtful.length
        ? `doubtful: ${doubtful.join(", ")}`
        : all.some((t) => t.split(/\s+/).length > MAX_WORDS)
          ? "too long"
          : all.some((t) => DANGLING.test(t) || cutShort(t, text))
            ? "cut off"
            : !all.every((t) => asHeard(t, text))
              ? "words not as heard"
              : undefined;
  return { ok: true, result: { title: all[0], sure: !held, ...(held && { held }), ...(points.length >= 2 && { points }) } };
}

// A point already on the screen, and a line the preacher said just after:
// is he putting its wording right ("distraction, not detraction", "I said
// set priorities")? Then the corrected title, which replaces the one up.
// Asked only when the line repeats the point's words (lib/live/point-fix.ts).
const FIX_SYSTEM = `You help a church's media team during a live service. Speech recognition transcribes the preacher and mishears words.
A sermon point is on the screen now, titled "title". The preacher has just said "line" ("before" is what came just before it).
Decide whether, in "line", he is restating this same point to put its wording right: saying it again with a word changed or stressed ("Distraction! Not detraction.", "I said set priorities"), or correcting what the screen shows.
If so, give the corrected title: his words for the point, short as a slide (usually 3 to 8 words), sentence case, no full stop, keeping the parts of the old title he didn't change.
If he is explaining the point, moving on, or saying it again unchanged, there is nothing to fix.
Answer in JSON only: {"fix": true, "title": "..."} or {"fix": false}.`;

export async function fixPointTitle(input: { title: string; line: string; before: string }): Promise<{ ok: true; title: string | null } | { ok: false; why: string }> {
  const answer = await askKimi(FIX_SYSTEM, JSON.stringify(input), { timeoutMs: 15_000, think: false });
  if (!answer.ok) return { ok: false, why: answer.why };
  const reply = answer.json as { fix?: unknown; title?: unknown } | null;
  const title = reply?.fix === true && typeof reply.title === "string" ? withoutLeadIn(reply.title.trim().replace(/[.。]+$/, "")).slice(0, 90) : "";
  // Only a real change, said in the line: never a title the line didn't say.
  if (!title || title.toLowerCase() === input.title.toLowerCase() || title.split(/\s+/).length > MAX_WORDS || !asHeard(title, `${input.line} ${input.title}`) || !acceptFix(input.title, title, input.line)) return { ok: true, title: null };
  return { ok: true, title };
}

// The preacher numbered from two: "…You have too many prayer points but you have never thanked God for salvation.
// Number two, we often forget to thank God for our freedom" (City of Christ Arepo, 2026-12-17), his first point
// stated without its number. The AI reads the minutes before point two for it, once; what it finds waits on a card
// for the operator, never on the screen by itself (as a title found looking back).

const FIRST_SYSTEM = `You help a church's media team during a live service. Speech recognition is transcribing the preacher, and it mishears words.
The preacher has just said his second point ("second", its signpost and words) without having numbered a first one. "said_before" is what he said in the few minutes before it. Find his first point there: the point he made before "Number two", stated without a number (often "one of those things…", "the first is…" said loosely, or the same pattern as the second point).
Not: his introduction, a story, a passage read, the sermon's title, a prayer, or something said in a testimony, the offering or the announcements.
If he plainly stated a first point, give its title for the screen by the same rules as a point's title: his own words, short (3 to 8 words, never more than 12), sentence case, no full stop, parallel to the second point. Otherwise say none was found.
Answer in JSON only: {"found": true, "title": "..."} or {"found": false}.`;

export async function findFirstPoint(input: { label: string; second: string; before: string }): Promise<{ ok: true; title: string | null } | { ok: false; why: string }> {
  const answer = await askKimiRetry(FIRST_SYSTEM, JSON.stringify({ second: { signpost: input.label, heard: input.second }, said_before: input.before }), { timeoutMs: TITLE_TIMEOUT_MS, withinMs: ASK_WITHIN_MS });
  if (!answer.ok) return { ok: false, why: answer.why };
  const reply = answer.json as { found?: unknown; title?: unknown } | null;
  const raw = reply?.found === true && typeof reply.title === "string" ? withoutLeadIn(reply.title.trim().replace(/[.。]+$/, "")) : "";
  // Too long or cut off: it isn't a point stated plainly.
  const title = raw && raw.split(/\s+/).length <= MAX_WORDS && !DANGLING.test(raw) && !isReference(raw) ? raw.slice(0, 90) : null;
  return { ok: true, title };
}
