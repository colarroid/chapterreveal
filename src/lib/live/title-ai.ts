import "server-only";
import { askKimiRetry } from "@/lib/summary/sermon";
import { asHeard, cutShort } from "./sermon-points";

// The sermon title the preacher has just announced (lib/live/sermon-title.ts),
// as it goes on the screen. Held to the same rules as a point's title
// (point-title.ts): his own words, every word as heard, and "sure" only when
// nothing was guessed. A sure title goes up by itself with Auto on; any other
// waits on a card for the operator. Used by api/sermons/title during a
// service and by the replay of past sermons.

const SYSTEM = `You help a church's media team during a live service. Speech recognition is transcribing the service, and it mishears words.
Someone may have just announced the title of the sermon. "heard" is the words from the cue ("I titled this…", "my subject this morning is…", "I want to talk about…") on; "said_before" is what was said in the two minutes or so before, for context.

First decide which part of the service this is, from "said_before" and "heard": "sermon" (the preacher about to preach or preaching his message), "testimony", "offering", "prayer", "announcements", "altar_call", or "other" (worship, a video, a drama…). Only in the sermon can it be the sermon's title.

Speech recognition often hears "sermon" as "seminar" or "salmon": read those as "sermon".

Decide whether this is the preacher announcing the title or topic of his sermon (the message he is preaching now or about to preach). It is NOT when it is: a testimony, song, hymn, book, video or programme being introduced ("the next testimony is titled…", "our hymn is titled…"); the church's theme for the year or month; another meeting's topic in the announcements ("the midweek service will hold on Wednesday… the topic is…"); a past or future message ("next week I will teach on…", "last week I preached on…"); or a passing remark ("I want to talk about my experience in the bank", "I want to talk to you"). An announced series name counts only when he says today's message is it.

If it is the sermon title, write it for the projector screen:
- His own words for the title, as he said them. Often he says it twice ("crossing over into transformation. Crossing over into transformation") or asks the church to repeat it ("Can you say the power of God?"). Leave out lead-ins ("simply this", "is", "what I titled") and anything he said after the title.
- Fix words the speech recognition clearly misheard ("bless to be a blessing" is "Blessed to be a blessing"). "doubtful": every word in your title you changed from what was heard, or that may have been misheard.
- Title case is not needed: sentence case, a capital for the first word, names and words for God. No full stop. Short, as a sermon title is: usually 2 to 8 words, never more than 12.
- "sure": true only when he clearly said the whole title in the words heard and your title keeps his exact wording. false when it's cut off, garbled, or you had to guess where it ends or what he meant.
- "passage": the Bible passage he names with the title in "heard" or at the end of "said_before" (e.g. "Genesis 12:1-3", "2 Corinthians 3:18"), or "" if none.

When "looking_back" is true, "heard" is instead the last few minutes before the sermon's first point, in which no title was caught: look through all of it for the preacher announcing the title of his sermon in any words ("the message I've called…", "what I'll be sharing with you is…"), by the same rules. Only a title he plainly announced, never a summary of what he talked about.

Answer in JSON only: {"part": "sermon", "title": true, "text": "...", "sure": true, "doubtful": [], "passage": ""} or {"part": "...", "title": false}.`;

/** The longest title that goes up by itself. */
const MAX_WORDS = 12;
/** A title ending on one of these stopped mid-phrase. */
const DANGLING = /\b(?:of|your|my|our|his|her|their|the|a|an|to|and|or|but|for|in|on|with|by|from|at|as|that|is|are|be|will|should|shall|must|can)$/i;
/** Words that only lead into the title. */
const LEAD_IN = /^(?:(?:is|was|simply|just|this|that|called|titled|entitled|:|,|-)\s+)+/i;

export interface SermonTitle {
  title: string | null;
  sure: boolean;
  /** No title: "not-a-title" or "no-title". */
  why?: string;
  /** A title that isn't sure: what held it back. */
  held?: string;
  /** The passage the AI heard named with it ("Genesis 12:1-3"), unchecked: the console reads it again with its own parser. */
  passage?: string;
  /** Not the title because it was said outside the sermon: the part the AI heard. */
  part?: string;
}

export async function titleSermon(input: { text: string; before?: string; strong?: boolean; lookBack?: boolean }): Promise<{ ok: true; result: SermonTitle } | { ok: false; why: string }> {
  // Asked again if it fails, within the time a title is still worth showing (askKimiRetry).
  const answer = await askKimiRetry(SYSTEM, JSON.stringify({ heard: input.text, ...(input.before && { said_before: input.before }), ...(input.lookBack && { looking_back: true }) }), { timeoutMs: 15_000, withinMs: 25_000 });
  if (!answer.ok) return { ok: false, why: answer.why };
  const reply = answer.json as { part?: unknown; title?: unknown; text?: unknown; sure?: unknown; doubtful?: unknown; passage?: unknown } | null;
  // Said outside the sermon (a testimony "titled…", a play in the announcements): not its title.
  const part = typeof reply?.part === "string" ? reply.part.trim().toLowerCase() : "";
  if (part && part !== "sermon" && part !== "other" && !input.lookBack) return { ok: true, result: { title: null, sure: false, why: "not-a-title", part } };
  const raw = reply?.title === true && typeof reply.text === "string" ? reply.text : "";
  const cleaned = raw.trim().replace(/^["“']+|["”']+$/g, "").replace(LEAD_IN, "").replace(/[.。!]+$/, "").trim();
  const title = cleaned ? (cleaned[0].toUpperCase() + cleaned.slice(1)).slice(0, 90) : "";
  if (!title) return { ok: true, result: { title: null, sure: false, why: reply?.title === false ? "not-a-title" : "no-title" } };
  const passage = typeof reply?.passage === "string" ? reply.passage.trim().slice(0, 40) : "";
  const doubtful = Array.isArray(reply?.doubtful) ? reply.doubtful.filter((w): w is string => typeof w === "string" && !!w.trim()) : [];
  const n = title.split(/\s+/).length;
  // After a plain cue ("I want us to look at Jehovah Jireh.") a title said once goes up by itself when the AI
  // confirms it, sure of every word (2026-12-15: in the AI test, every title held only for being said once was
  // real; the sentences that weren't titles, the AI wasn't sure of). When the AI hedges, only a title said
  // twice, or after a clear cue, still goes up.
  const twice = said(title, input.text) >= 2;
  // Said plainly, straight after the cue and whole ("I've titled this blessed to be a blessing."):
  // it goes up even when the AI hedged. Its "sure" varied from run to run on the same words.
  const plain = !doubtful.length && n <= 8 && !DANGLING.test(title) && (input.strong || twice) && rightAfterCue(title, input.text);
  // Found looking back, after the sermon moved on to its points: a card for the operator, never up by itself.
  const held = part === "other" && !input.lookBack
    ? "AI not sure it's the sermon"
    : input.lookBack
    ? !asHeard(title, input.text)
      ? "words not as heard"
      : "found looking back"
    : reply?.sure !== true && !plain
      ? "AI not sure"
      : doubtful.length
        ? `doubtful: ${doubtful.join(", ")}`
        : n > MAX_WORDS
          ? "too long"
          : DANGLING.test(title) || cutShort(title, input.text)
            ? "cut off"
            : !asHeard(title, input.text)
              ? "words not as heard"
              : undefined;
  return { ok: true, result: { title, sure: !held, ...(held && { held }), ...(passage && { passage }) } };
}

/** How many times the title's words were said in a row in `heard` (allowing small differences). */
export function said(title: string, heard: string): number {
  const norm = (s: string) => s.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();
  const t = norm(title);
  if (!t) return 0;
  return norm(heard).split(t).length - 1;
}

/**
 * The title, word for word, within the first few words heard (straight after
 * the cue) and ended there: a full stop, a comma, the end, or said again.
 */
export function rightAfterCue(title: string, heard: string): boolean {
  const words = title.toLowerCase().match(/[a-z0-9']+/g);
  if (!words?.length) return false;
  const m = new RegExp(`\\b${words.map((w) => w.replace(/'/g, "['’]?")).join("[^a-z0-9']+")}\\b`, "i").exec(heard.replace(/[’]/g, "'"));
  if (!m) return false;
  const lead = heard.slice(0, m.index).match(/[a-z0-9']+/gi)?.length ?? 0;
  const next = heard.slice(m.index + m[0].length);
  return lead <= 8 && /^(?:\s*$|\s*[.!?,;:"”])/.test(next);
}
