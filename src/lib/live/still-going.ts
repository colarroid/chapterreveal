import { churchLine } from "./chatter";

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
/**
 * Fewer words than this in that stretch: too little to judge, so the
 * service goes on without asking the AI. Singing and a quiet offering come
 * out as next to no words: at City of Christ Arepo (2026-12-13) 39 words in
 * twenty minutes answered "no service", and listening stopped as the
 * closing prayer and announcements went on. A room that's really quiet is
 * the silence rule's to end (use-live-service.ts), not this.
 */
export const FEW_WORDS = 40;
/** Lines naming anything of a service (lib/live/chatter.ts), heard after a "no", that lift it. */
export const LIFT_AFTER = 3;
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

/**
 * The AI's last "no service is going on", held until the operator answers,
 * the next check, or the service plainly goes on: LIFT_AFTER lines naming
 * God, prayer, the Bible… heard after it. Held for the whole hour, a "no"
 * stopped listening at City of Christ Arepo (2026-12-13) five minutes into
 * a closing prayer the AI never read.
 */
export class NotServiceVerdict {
  private no = false;
  private serviceLines = 0;
  /** Why the AI said no, for History. */
  why = "";

  /** The AI's answer. */
  answer(going: boolean, why = "") {
    this.no = !going;
    this.why = going ? "" : why;
    this.serviceLines = 0;
  }

  /** A line heard: enough of a service's lines after a "no" lift it. */
  line(text: string) {
    if (!this.no || !churchLine(text)) return;
    if (++this.serviceLines >= LIFT_AFTER) this.answer(true);
  }

  /** The operator said it's still a service, or listening started again. */
  clear() {
    this.answer(true);
  }

  /** Whether no service is going on, as far as the AI's last answer says. */
  get notService() {
    return this.no;
  }
}
