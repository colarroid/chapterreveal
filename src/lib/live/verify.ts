import "server-only";
import { askKimi } from "@/lib/summary/sermon";

// A second look before a "Likely" verse goes up by itself: the reference
// reader and the quote matcher are fast but read words, not meaning, and a
// Likely verse from them was wrong about half the time (City of Christ,
// 2026-11-19: "Holy Spirit has a will" matched Ephesians 4:30). The AI reads
// what the preacher just said beside the verse and says whether it's that
// verse. Yes: it goes up. No, or no answer in time: it stays a card.
// From api/sermons/verify during a service, and its replay over past ones.

const SYSTEM = `You help a church's media team during a live service. Speech recognition is transcribing the preacher, and it mishears words.
"heard" is what the preacher has just said (the last few sentences). "verse" is a Bible verse the system thinks they are on now, with its text.

Answer true only when the preacher is, right now, clearly reading or quoting this verse (its words, give or take mishearing and small changes like "you" for "thee"), or pointing to it by its reference. Spoken numbers run together: "Proverbs thirty eight to nine" can be Proverbs 30:8-9.
Answer false when the words only share a common phrase with it ("God is good", "in the name of Jesus"), when they are praying or preaching in their own words that merely sound like it, when another verse fits them better, or when you are unsure.

Answer in JSON only: {"verse_now": true} or {"verse_now": false}.`;

/**
 * The AI has this long: a check that comes later than this isn't worth
 * waiting for. Just under the console's own limit (VERIFY_LATE_MS, 6 s, in
 * scriptures/console.tsx), with room for the trip there and back: at 4 s, about
 * 4 in 10 checks over two weeks of services (2026-11-12 to 25) ended "AI
 * didn't answer", answers the console would still have used.
 */
export const VERIFY_TIMEOUT_MS = 5500;

export async function verifyVerse(input: { heard: string; ref: string; text: string }, timeoutMs = VERIFY_TIMEOUT_MS): Promise<{ ok: true; yes: boolean } | { ok: false; why: string }> {
  const answer = await askKimi(SYSTEM, JSON.stringify({ heard: input.heard, verse: `${input.ref}: ${input.text}` }), { timeoutMs, think: false });
  if (!answer.ok) return { ok: false, why: answer.why };
  return { ok: true, yes: (answer.json as { verse_now?: unknown } | null)?.verse_now === true };
}
