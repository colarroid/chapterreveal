import "server-only";
import { askKimi, OUT_OF_CREDIT } from "@/lib/summary/sermon";
import { saysNothing } from "./answer-check";
import { KJV_SHAPE } from "@/lib/scripture/kjv-shape";
import { parseSearch, type VerseRef } from "@/lib/scripture/parser";

// The answer to a real question the preacher has, asked or stopped over ("either sixteen or twelve
// years, let me fact check that"), when it isn't among the facts the browser answers itself. Picked
// out in the browser first (lib/live/bible-question.ts), from api/sermons/question. A card for the
// operator; one from the Bible is dropped when the verse doesn't back it (lib/live/answer-check.ts).

const SYSTEM = `You help a church's media team during a live service. Speech recognition is transcribing the preacher, and it mishears words, names above all ("King Eaz" is King Ahaz, "cow marks" is Karl Marx).
"before" is what the preacher has just been saying. "now" is a line where they ask a question of fact, or stop because they aren't sure of one.

A name or number they guess at is a doubt, not a clue: go by what they describe, and don't give their guess back unless you know it's right.

Work out the one fact they want, from "before" and "now", and answer it:
{"asked": "How long did King Ahaz reign?", "answer": "16 years", "verse": "2 Kings 16:2"}
"asked": that question, in at most 12 words. "answer": at most 12 words, no explanation. "verse": the one verse that states the answer, or null when the fact isn't in the Bible (history, science, who said a saying).

Answer {"answer": null} when: the question is rhetorical or asks for an opinion; it's about today's people, this church or the preacher's own life; you can't tell what it refers to; more than one answer would fit; or you aren't certain of the answer. A wrong answer is far worse than none.

Answer in JSON only.`;

export interface Found {
  asked: string;
  answer: string;
  /** None: from outside the Bible. */
  ref: VerseRef | null;
}

/** Most answers are back in two seconds: one this late is asked for a second time, and the first back is used. */
const AGAIN_MS = 2_800;
/** Later than this the preacher has moved on. */
const WITHIN_MS = 8_000;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function askQuickly(user: string) {
  const ask = (timeoutMs: number) => askKimi(SYSTEM, user, { timeoutMs, think: false });
  const first = ask(WITHIN_MS);
  const early = await Promise.race([first, wait(AGAIN_MS)]);
  if (early && (early as Awaited<typeof first>).ok) return early as Awaited<typeof first>;
  const failed = early as Awaited<typeof first> | undefined;
  if (failed && !failed.ok && (failed.why === OUT_OF_CREDIT || failed.why === "Kimi key not set")) return failed;
  const second = ask(WITHIN_MS - AGAIN_MS);
  const good = (p: typeof first) => p.then((a) => (a.ok ? a : Promise.reject(a)));
  return Promise.any([good(first), good(second)]).catch(() => second);
}

export async function answerQuestion(now: string, before: string): Promise<{ ok: true; found: Found | null } | { ok: false; why: string }> {
  const got = await askQuickly(JSON.stringify({ before, now }));
  if (!got.ok) return { ok: false, why: got.why };
  const { asked, answer, verse } = (got.json ?? {}) as { asked?: unknown; answer?: unknown; verse?: unknown };
  if (typeof answer !== "string" || !answer.trim() || typeof asked !== "string" || !asked.trim()) return { ok: true, found: null };
  const found = { asked: asked.trim().slice(0, 140), answer: answer.trim().slice(0, 120) };
  if ((typeof verse !== "string" || !verse.trim()) && saysNothing(found.answer)) return { ok: true, found: null };
  if (typeof verse !== "string" || !verse.trim()) return { ok: true, found: { ...found, ref: null } };
  const ref = parseSearch(verse.trim().slice(0, 40), KJV_SHAPE);
  // A verse given but not one there is: not to be trusted.
  if (ref?.verseStart === undefined) return { ok: true, found: null };
  return { ok: true, found: { ...found, ref } };
}
