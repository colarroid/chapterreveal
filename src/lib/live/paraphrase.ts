import "server-only";
import { askKimi } from "@/lib/summary/sermon";
import { KJV_SHAPE } from "@/lib/scripture/kjv-shape";
import { parseSearch, type VerseRef } from "@/lib/scripture/parser";

// A verse the preacher put in their own words ("the Bible says God loved the
// world so much He gave His only Son"), which the console can't find by its
// wording (lib/scripture/verse-text.ts matches the words themselves). Asked
// only for lines that sound like scripture (lib/live/paraphrase-cue.ts), from
// api/sermons/paraphrase; the answer is a card for the operator, never put on
// screen by itself.

const SYSTEM = `You help a church's media team during a live service. Speech recognition is transcribing the preacher, and it mishears words.
"heard" is what the preacher just said. They may be quoting or paraphrasing a Bible verse in their own words, without saying where it is.

If they are clearly quoting or paraphrasing one specific Bible verse (or a few verses together), give its reference, e.g. "John 3:16" or "Philippians 4:6-7".
Only when you are sure which verse it is: a saying that's in several places, a general Bible theme ("God is love", "faith can move mountains" said loosely), a story retold, or words that only sound biblical are not a verse. Then answer {"verse": null}.

Answer in JSON only: {"verse": "John 3:16"} or {"verse": null}.`;

/** The AI's "too many at once" (429): wait a little and ask again, longer each time. */
const BUSY_WAIT_MS = 1500;

/** `tries`: how many times to ask when the AI is busy (a service asks twice: a card later than that isn't worth it). */
/** `deadline` (a time): no asking again that would run past it. */
export async function findParaphrase(heard: string, tries = 2, deadline = Infinity): Promise<{ ok: true; ref: VerseRef | null } | { ok: false; why: string }> {
  let answer = await askKimi(SYSTEM, JSON.stringify({ heard }), { timeoutMs: 8000, think: false });
  for (let i = 1; i < tries && !answer.ok && /429/.test(answer.why) && Date.now() + BUSY_WAIT_MS * i + 8000 < deadline; i++) {
    await new Promise((r) => setTimeout(r, BUSY_WAIT_MS * i));
    answer = await askKimi(SYSTEM, JSON.stringify({ heard }), { timeoutMs: 8000, think: false });
  }
  if (!answer.ok) return { ok: false, why: answer.why };
  const verse = (answer.json as { verse?: unknown } | null)?.verse;
  if (typeof verse !== "string" || !verse.trim()) return { ok: true, ref: null };
  // Read as the search box reads it, against the KJV's chapters and verses:
  // a verse that doesn't exist (an AI's guess gone wrong) comes back as nothing.
  const ref = parseSearch(verse.trim().slice(0, 40), KJV_SHAPE);
  // A verse, not a whole chapter: the preacher said words from one.
  return { ok: true, ref: ref?.verseStart !== undefined ? ref : null };
}
