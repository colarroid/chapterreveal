// Listening that's only hearing conversation: the service over and the
// console left on, or the media team chatting by the microphone. At RCCG LP70
// (2026-12-06) it listened to four hours of talk after the service, and at
// Harvesting Faith (2026-12-03) to the evening's chat; transcription is paid
// by the minute, and nothing in it is for the screen.
//
// Told apart by what any part of a service says: in three weeks of services
// at eight churches, every 30 minutes of a service (announcements, offering
// and long breaks included) had several lines naming God, Jesus, the Bible,
// prayer, praise…; the talk around them had none, over 50 to 140 lines. The
// two closest were talk too: Habitat's team trying out vMix, and Harvesting
// Faith's before its vigil. So after 30 minutes of speech with at most one
// such line the console asks whether the service is still going, and stops
// listening if nobody answers in 5 minutes and it's still talk (end_reason
// "chatter", migration 0108).

/** The stretch looked at. */
export const CHATTER_WINDOW_MS = 30 * 60_000;
/** Lines heard in it before it can be judged (a quiet room isn't talk: silence ends a service itself). */
const MIN_LINES = 30;
/** At most this many lines naming anything of a service in it. */
const MAX_CHURCH_LINES = 1;
/** Asked, then this long to answer before listening stops. */
export const CHATTER_ANSWER_MS = 5 * 60_000;

const CHURCH = /\b(?:god|jesus|lord|amen|hallelujah|halleluyah|bible|pray(?:er|ing|s)?|praise|holy|spirit|church|glory|worship|christ|scripture|verse|chapter|faith|grace|heaven|bless(?:ed|ing)?|father|savio(?:u)?r|gospel|word of)\b/i;

/** Whether a line says anything of a service. */
export const churchLine = (text: string) => CHURCH.test(text);

/** Watches the lines heard for talk that isn't a service. */
export class ChatterWatch {
  private lines: { at: number; church: boolean }[] = [];
  /** Lines before this don't count ("Keep listening" pressed, or listening started). */
  private from: number;

  constructor(now: number) {
    this.from = now;
  }

  /** A finished line heard. */
  line(text: string, now: number) {
    this.lines.push({ at: now, church: churchLine(text) });
    const since = now - CHATTER_WINDOW_MS;
    while (this.lines.length && this.lines[0].at < since) this.lines.shift();
  }

  /** Whether the last 30 minutes were talk, not a service. */
  chatter(now: number): boolean {
    if (now - this.from < CHATTER_WINDOW_MS) return false;
    const recent = this.lines.filter((l) => l.at >= now - CHATTER_WINDOW_MS && l.at >= this.from);
    return recent.length >= MIN_LINES && recent.filter((l) => l.church).length <= MAX_CHURCH_LINES;
  }

  /** The operator said it's still a service: judged afresh from now. */
  keep(now: number) {
    this.from = now;
  }
}
