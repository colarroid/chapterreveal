// Whether the service is in prayer now, from how the last few lines sound:
// spoken to God ("Father, we thank you", "Lord, we ask"), closed in his name
// ("in Jesus' name", "amen"), declared over the people ("we decree",
// "receive it", "every power… be destroyed by fire"). While it is, a verse
// heard doesn't go up by itself: prayer quotes scripture all the time ("your
// word says in the beginning was the Word…" put John 1:1, 1:3 and 1:5 up in
// a prayer at The Habitat Church, 2026-11-29), and the church may not want
// it on the screen. It stays a card for the operator (lib/live/auto-show.ts).
//
// One line is never enough (a sermon says "in Jesus' name" and "amen" too):
// it's prayer when several lines in the last half minute or so sound like it.

/** A line's signs of prayer: strong ones count 2, weaker 1. */
const STRONG = [
  /\bin (?:the )?(?:mighty |precious |matchless )?name of jesus\b/,
  /\bin jesus'?s? (?:mighty |precious |matchless )?name\b/,
  /\b(?:let us|let's|we|i|shall we|can we) (?:all )?pray\b/,
  /\b(?:father|lord|god|jesus),? (?:we|i) (?:thank|bless|pray|ask|come|worship|magnify|praise|give|honou?r|glorify|exalt|appreciate|receive|declare|decree|commit|present)\b/,
  /\b(?:we|i) (?:thank|bless|worship|magnify|praise|honou?r|glorify|exalt|adore|appreciate) you\b/,
  /\b(?:we|i) (?:decree|declare)\b/,
  // "I prophesy to your life": declared over the people, like a decree (City of Christ Arepo, 2026-12-09).
  /\bi prophesy\b/,
  /\b(?:heavenly|dear|our|precious|righteous|holy) father\b/,
  /\b(?:oh|o|dear) (?:lord|god|father)\b/,
  /\bby fire\b/,
  /\breceive (?:it|grace|the grace|your|that|healing|strength) (?:in|now)\b/,
];
const WEAK = [
  /\bamen\b/,
  /\b(?:we|i) ask (?:you|that|for)\b/,
  /\bgrant (?:us|unto|me|them)\b/,
  /\byou are (?:worthy|holy|good|faithful|mighty|great|awesome|wonderful|the (?:lord|king|god))\b/,
  /\byour (?:word|name|mercy|grace|presence|spirit|will) (?:says|tells|is|be|shall)\b/,
  /\bevery (?:power|spirit|arrow|cord|chain|curse|yoke|altar|plan|agenda)\b/,
  /\bbe (?:destroyed|scattered|roasted|consumed|broken|nullified|cancelled|canceled)\b/,
  /\bthank you,? (?:lord|father|jesus|god)\b/,
  // The people led into thanksgiving: "give quality thanks unto God", "glorify him", "thank him for the
  // gift of life". Its numbered items aren't sermon points (City of Christ Arepo, 2026-12-09). Not "praise
  // the Lord": said all through a sermon as a greeting, it held Acts 10:47 back in a replay of 30 days.
  /\bgive (?:\w+ )?thanks\b/,
  /\b(?:thank|glorify|worship|magnify|exalt) (?:him|god|the lord|jesus)\b/,
];

/**
 * A reading announced: "We'll be reading from the book of Galatians six",
 * "let's read", "turn with me to", "open your Bible", "our text". That's not
 * prayer, whatever came before: a prayer meeting that reads a passage and
 * then prays it (The Habitat Church, 2026-11-27) reads it on the screen.
 */
// ("Turn to your neighbour and say…" isn't a reading: in 30 sermons from YouTube, 2026-11-29, it was what "turn to" meant.)
const READING = /\b(?:(?:we|i)(?:'ll| will| are| am|'m)? (?:be )?read(?:ing)?|let'?s read|let us read|we read|read(?:ing)? (?:from|with me)|turn (?:with me )?to(?! (?:your|the|a|somebody|someone|him|her|them)\b)|open (?:your|our) bibles?|(?:our|the) text|the book of|scripture (?:for|says|reading))\b/;

/** The prayer closed: "In Jesus' name, we have prayed." What's said next is the service going on (New Heritage, 2026-12-31). */
const PRAYED_MS = 8_000;
const PRAYED = /\b(?:we have|we've|have|we are) prayed\b/;

/** How much a line sounds like prayer: 0 not at all; 2 or more is clear. */
export function prayerScore(text: string): number {
  const t = text.toLowerCase().replace(/[’`]/g, "'");
  let score = 0;
  for (const re of STRONG) if (re.test(t)) score += 2;
  for (const re of WEAK) if (re.test(t)) score += 1;
  return score;
}

/** The lines that decide: those heard in the last this long. */
export const PRAYER_WINDOW_MS = 40_000;
/** Prayer when the lines of the window add up to this... */
export const PRAYER_SCORE = 6;
/** ...from at least this many lines (one long line of a sermon isn't a prayer). */
export const PRAYER_LINES = 3;
/** Once in prayer, it stays so this long after the last line that sounded like it (a verse read in the middle of a prayer). */
export const PRAYER_HOLD_MS = 20_000;

/** Follows the service's finished lines and says whether it's in prayer now. */
export class PrayerWatch {
  private lines: { at: number; score: number }[] = [];
  private until = 0;

  hear(text: string, at: number) {
    const t = text.toLowerCase().replace(/[’`]/g, "'");
    if (READING.test(t)) {
      // A reading announced: prayer is over, and the next has to build up again.
      this.lines = [];
      this.until = 0;
      return;
    }
    const score = prayerScore(text);
    this.lines.push({ at, score });
    while (this.lines.length && this.lines[0].at < at - PRAYER_WINDOW_MS) this.lines.shift();
    const counted = this.lines.filter((l) => l.score > 0);
    const sum = counted.reduce((n, l) => n + l.score, 0);
    if (sum >= PRAYER_SCORE && counted.length >= PRAYER_LINES) this.until = at + PRAYER_HOLD_MS;
    // Closed: over in a moment, and the next has to build up again.
    if (PRAYED.test(t)) {
      this.until = Math.min(this.until, at + PRAYED_MS);
      this.lines = [];
    }
  }

  /**
   * A verse named in full ("Psalm one thirty two verse fifteen says"): a
   * reading, so prayer is over and the verses read go on the screen, as
   * after a reading announced.
   */
  named() {
    this.lines = [];
    this.until = 0;
  }

  /** In prayer now. */
  praying(now: number): boolean {
    return now < this.until;
  }

  reset() {
    this.lines = [];
    this.until = 0;
  }
}
