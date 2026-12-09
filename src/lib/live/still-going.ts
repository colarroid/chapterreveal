// Is a church service still going on? Asked of the AI once a service has run
// an hour, then every hour (api/services/still-going): a console left
// listening to a room after the service, a TV, or the media team chatting is
// paid by the minute and its words are no service (RCCG LP70, 2026-12-07).
// Worship, prayer, preaching, announcements, testimonies and the offering
// are all a service; only what's clearly none of these is "no". Said no, the
// console asks the operator, and stops listening if nobody answers in five
// minutes (the same question as lib/live/chatter.ts).

/** First asked once the service has run this long... */
export const FIRST_CHECK_MS = 60 * 60_000;
/** ...then this often. */
export const CHECK_EVERY_MS = 60 * 60_000;
/** The stretch of transcript the AI reads. */
export const LOOK_BACK_MS = 20 * 60_000;
/** Fewer words than this in that stretch: nothing is being said, no AI needed. */
export const FEW_WORDS = 40;
/** At most this much of the stretch goes to the AI (its most recent part). */
export const MAX_CHARS = 12_000;

export const STILL_GOING_PROMPT = `You are given the last twenty minutes of what a microphone in a church heard, transcribed automatically (so words may be misheard).
Decide whether a church service or meeting is still going on. Any part of a service counts: worship songs, prayer, preaching or teaching, Bible reading, announcements, testimonies, the offering, a welcome, a benediction, a prayer meeting or a vigil.
It is NOT a service when it is clearly something else: people chatting casually after or before the service, a sound check or the media team testing, a television, radio or video playing that isn't the service, or unrelated conversation.
When unsure, answer that the service is going on.
Reply with JSON only: {"service": true or false, "why": "a few words"}`;

/** The AI's answer, read safely: anything unclear counts as the service going on. */
export function readAnswer(json: unknown): { going: boolean; why: string } {
  const a = (json ?? {}) as { service?: unknown; why?: unknown };
  const why = typeof a.why === "string" ? a.why.slice(0, 200) : "";
  return { going: a.service !== false, why };
}

/** The words to send: the latest part of the stretch, whole lines. */
export function stretchOf(lines: string[]): { text: string; words: number } {
  const words = lines.reduce((n, l) => n + l.split(/\s+/).filter(Boolean).length, 0);
  let text = "";
  for (let i = lines.length - 1; i >= 0; i--) {
    const next = lines[i].trim();
    if (!next) continue;
    if (text.length + next.length + 1 > MAX_CHARS) break;
    text = text ? `${next}\n${text}` : next;
  }
  return { text, words };
}
