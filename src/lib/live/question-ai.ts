import "server-only";
import { askKimiRetry } from "@/lib/summary/sermon";
import { KJV_SHAPE } from "@/lib/scripture/kjv-shape";
import { parseSearch, type VerseRef } from "@/lib/scripture/parser";

// The Bible's answer to a question the preacher put to the church ("Who said that to David?"),
// picked out in the browser first (lib/live/bible-question.ts), from api/sermons/question. A card for
// the operator; the console drops it when the passage given doesn't back it (lib/live/answer-check.ts).

const SYSTEM = `You help a church's media team during a live service. Speech recognition is transcribing the preacher, and it mishears words.
"before" is what the preacher has just been saying. "question" is a question they then asked the congregation.

If it is a question of fact that the Bible answers, and "before" makes clear which passage or person is meant, give the short answer and the verse that says it:
{"answer": "Nathan the prophet", "verse": "2 Samuel 12:7"}
The answer is at most 10 words, using the Bible's own words where you can. The verse is the one that states the answer.

Answer {"answer": null} when the question is rhetorical, is about today's people or church, asks for an opinion or a reason the Bible doesn't state, or when you aren't sure what it refers to. Most questions in a sermon are like that. A wrong answer is far worse than none.

Answer in JSON only.`;

export async function answerQuestion(question: string, before: string): Promise<{ ok: true; found: { answer: string; ref: VerseRef } | null } | { ok: false; why: string }> {
  // Later than this the preacher has moved on.
  const got = await askKimiRetry(SYSTEM, JSON.stringify({ before, question }), { timeoutMs: 8000, withinMs: 12_000, tries: 2 });
  if (!got.ok) return { ok: false, why: got.why };
  const { answer, verse } = (got.json ?? {}) as { answer?: unknown; verse?: unknown };
  if (typeof answer !== "string" || !answer.trim() || typeof verse !== "string") return { ok: true, found: null };
  const ref = parseSearch(verse.trim().slice(0, 40), KJV_SHAPE);
  if (ref?.verseStart === undefined) return { ok: true, found: null };
  return { ok: true, found: { answer: answer.trim().slice(0, 120), ref } };
}
