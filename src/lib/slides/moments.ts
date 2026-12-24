// The parts every service has (Slides → Every service), and hearing one
// start: "let's package our offering" brings the church's Offering slide as a
// card for the operator to show (slide-offers.ts). Never put up by itself.
//
// Heard from words that only the start of that part uses, never the word in
// passing (a sermon mentions offerings and birthdays too). Free: no AI, on
// this computer.
// (This replaced guessing by meaning from what was said before a slide went
// up in earlier services: 3 right in 86, to 2026-12-23.)

export const MOMENTS = ["welcome", "first_timers", "offering", "announcements", "birthdays", "prayer", "closing", "other"] as const;
export type Moment = (typeof MOMENTS)[number];
/** The parts that can be heard starting. */
export type HeardMoment = Exclude<Moment, "other">;

export const MOMENT_NAMES: Record<Moment, string> = {
  welcome: "Welcome",
  first_timers: "First timers",
  offering: "Offering",
  announcements: "Announcements",
  birthdays: "Birthdays",
  prayer: "Prayer",
  closing: "Closing",
  other: "Your own",
};

export const isMoment = (v: unknown): v is Moment => MOMENTS.includes(v as Moment);

const MONTH = "january|february|march|april|may|june|july|august|september|october|november|december";
const LETS = "(?:let'?s|let us|(?:want|like) us to|please|kindly|quickly|can we|(?:we are|we're) (?:going to|gonna)|(?:we will|we'll))";

/**
 * The words each part starts with. Plain patterns with \b, so the same ones
 * can be run over past services in the database (\y there) to grade them.
 */
export const STARTS: Record<HeardMoment, string> = {
  offering: [
    "\\b(?:it'?s|it is|now is(?: the| that)?) time (?:for us )?(?:to|for|when) (?:\\w+ ){0,4}(?:offerings?|tithes?|substance)\\b",
    "\\b(?:it'?s|it is) offering time\\b",
    "\\b(?:church|lord|hallelujah)[.,!]? offering time\\b",
    `\\b${LETS} (?:\\w+ ){0,3}(?:package|pack|bring(?: out)?|collect|take|give) (?:\\w+ ){0,1}(?:our|your|the) offerings?\\b(?! (?:box|before))`,
    "\\b(?:honou?r|bless) (?:the lord|god) with our substance\\b",
    "\\bbring our tithes? and (?:our )?offerings?\\b",
    "\\bgive electronically\\b",
    "\\baccount (?:details?|numbers?) (?:\\w+ ){0,6}(?:on the screen|displayed|projected)\\b",
  ].join("|"),
  announcements: [
    "\\b(?:listen(?:ing)? to|switch to|continue with|take|taking|make|making|read) (?:the |our |this |some |a few |following )*(?:quick |short |brief )?(?:following )?announcements?\\b(?! (?:of|to say|about)\\b)",
    "\\b(?:announcements? time|time for (?:the |our )?announcements?|today'?s announcements?|quick announcement)\\b",
  ].join("|"),
  first_timers: [
    "\\b(?:do we have|do you have|welcome|celebrate|any|recogni[sz]e|appreciate) (?:\\w+ ){0,4}first[- ]?timers?\\b",
    "\\b(?:today|this) is your (?:very )?first (?:time|sunday) (?:in|at|here|with|worshipp?ing|being|joining|coming)\\b",
    "\\b(?:if|because) (?:today|this) is your (?:very )?first time\\b",
    "\\b(?:here|with us|joining us|in our midst) (?:\\w+ )?for the (?:very )?first time\\b",
  ].join("|"),
  birthdays: [
    `\\b(?:${MONTH}|birthday) (?:birthday )?celebrants?\\b`,
    "\\b(?:if|because) (?:it was|it is|it's|today is|this (?:past |last )?week was|this week is|(?:past |last )week was) your birthday\\b",
    "\\bthis (?:past|last) week,? was your birthday\\b",
    "\\b(?:birthdays?|wedding anniversar(?:y|ies)|anniversar(?:y|ies)) (?:or|and) (?:your |their |our |of )?(?:wedding anniversar(?:y|ies)|anniversar(?:y|ies)|birthdays?)\\b",
    "\\bhappy birthday to (?:all|everyone|every one|our)\\b",
    "\\beveryone celebrating (?:their|your|a) birthday\\b",
  ].join("|"),
  prayer: [
    // Not "some prayer points" or "the prayer point" in passing: half of those were the sermon.
    "\\b(?:first|final) prayer points?\\b",
    "\\b(?:have|take|pray(?: on)?)(?: just)?(?: about)? (?:one|two|three|four|five|few|a few) (?:\\w+ )?prayer points?\\b",
    "\\b(?:let'?s|let us|can we|shall we) (?:\\w+ ){0,3}(?:rise|stand|be on our feet|get on our feet)(?: up)?(?: on our feet)? (?:\\w+ ){0,2}(?:to|and|as we|let'?s|let us) (?:\\w+ )?pray\\b",
  ].join("|"),
  closing: [
    "\\b(?:share|say|receive) the grace\\b(?! (?:of god|to|and the power)\\b)",
    "\\bin the fellowship of the holy (?:spirit|ghost)\\b",
    "\\b(?:have a|enjoy a|do have a) (?:\\w+ )?(?:glorious|wonderful|great|blessed|fruitful|beautiful|lovely|good) week\\b",
    "\\bgo in peace\\b",
  ].join("|"),
  welcome: [
    "\\b(?:you'?re|you are|we) (?:all )?(?:highly |specially |warmly )?welcome (?:you )?(?:all )?to (?:the |our |today'?s |this )?(?:\\w+ ){0,3}(?:church|service|assembly|house of god|presence of god)\\b",
    // Not "good morning, church": everyone who comes up to testify says it.
    "\\bwelcome to (?:church|(?:our|today'?s|this)(?: \\w+){0,2} (?:service|church))\\b",
  ].join("|"),
};

const PATTERNS = Object.fromEntries(Object.entries(STARTS).map(([k, v]) => [k, new RegExp(v)])) as Record<HeardMoment, RegExp>;
/** Checked in this order: "as we give our offering, let's listen to the following announcement" is the announcements starting. */
const ORDER: HeardMoment[] = ["announcements", "first_timers", "birthdays", "offering", "closing", "prayer", "welcome"];

/** The same part said again within this long is the same moment going on. */
export const MOMENT_AGAIN_MS = 30 * 60_000;
/** Welcoming the church is how a service opens: later on it's something else. */
const WELCOME_WITHIN_MS = 60 * 60_000;
/** The words carried over from the line before: "…to give our | offering". */
const CARRY = 9;

export const plain = (text: string) => text.toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, " ").trim();

/** Follows a service's finished lines and says when a part starts. */
export class MomentWatch {
  private service: string | null = null;
  private began = 0;
  private tail = "";
  private last = new Map<HeardMoment, number>();

  /** The part this line starts, or null. */
  hear(service: string, text: string, at: number): HeardMoment | null {
    if (service !== this.service) {
      this.service = service;
      this.began = at;
      this.tail = "";
      this.last.clear();
    }
    const line = plain(text);
    const joined = this.tail ? `${this.tail} ${line}` : line;
    this.tail = line.split(" ").slice(-CARRY).join(" ");
    for (const m of ORDER) {
      if (!PATTERNS[m].test(joined)) continue;
      if (m === "welcome" && at - this.began > WELCOME_WITHIN_MS) continue;
      const before = this.last.get(m);
      this.last.set(m, at);
      // Still going on: heard again all the way through it.
      if (before !== undefined && at - before < MOMENT_AGAIN_MS) continue;
      return m;
    }
    return null;
  }
}
