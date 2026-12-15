// The sermon's title, as the preacher announces it: "So I titled this
// crossing over into transformation", "The title of my sermon is simply
// this, the power of God", "My subject this morning is the empowered gift".
// Heard from the finished sentences of the transcript, like the points
// (sermon-points.ts); the words after the cue go to the AI for the title as
// it goes on the screen (api/sermons/title, lib/live/title-ai.ts), and the
// passage he names with it goes at the bottom.
//
// "Sermon" is often heard as "seminar" (Grace Assembly, 2026-12-15: "So
// today's seminar is titled the life of Christ in us"), or "salmon": both
// count as "sermon" in the cues, and a seminar isn't passed over.
//
// Cues taken from 40 sermon transcripts and our churches' services
// (2026-10 to 2026-12). "Titled" is said of more than sermons: testimonies
// ("is from Valerie and is titled God's faithfulness", New Heritage), hymns
// ("the title of the hymn is Onward Christian Soldiers", City of Christ),
// books and church programmes. Those are passed over here when the words
// say so, and the AI is asked about the rest with what came before.

import { detect, formatRef, parseSearch, type BibleShape } from "@/lib/scripture/parser";

/** A cue that names the title outright ("titled", "the title of my message"). */
const STRONG: RegExp[] = [
  // "I titled this…", "we titled this…", "a subject I've titled…", "what I titled The Pursuit".
  /\b(?:i|we|i've|we've|i have|we have)\s+(?:titled|entitled)\b/i,
  // "A message that's titled…", "Message entitled, have you received?", "the series titled…".
  /\b(?:message|sermon|seminar|salmon|teaching|word|subject|topic|talk|series|study)\s+(?:that's\s+|that\s+is\s+|which\s+is\s+|is\s+)?(?:titled|entitled|called)\b/i,
  // "Titled today's message a heart that remembers."
  /\btitled\s+(?:today's|this|the|my)\s+(?:message|sermon|seminar|salmon|word|teaching)\b/i,
  // "The title of my sermon is…", "the title of this short word…", "the title of today's message".
  /\bthe\s+title\s+of\s+(?:my|the|this|today's|our|tonight's|this\s+morning's)\s+(?:short\s+)?(?:message|sermon|seminar|salmon|teaching|word|talk|discourse|exhortation)\b/i,
  // "My subject this morning is…", "our topic for this morning is…".
  /\b(?:my|our|today's|tonight's|this\s+morning's)\s+(?:message|sermon|seminar|salmon|subject|topic|title)(?:\s+(?:for|of))?(?:\s+(?:today|tonight|this\s+(?:morning|afternoon|evening|night|service)))?\s+(?:is|will\s+be)\b/i,
  // "The message this morning is…": with "the", only with the day said.
  // "I want to call it the goodness of God…", "something I tagged, the mind of Christ…" (Hope Nation, 2026-10-25 and 11-29).
  /\b(?:i|we)\s+(?:want\s+to\s+|would\s+like\s+to\s+|will\s+|'ll\s+|am\s+going\s+to\s+|'m\s+going\s+to\s+)?(?:call|tag|name)\s+(?:it|this|this\s+message|today's\s+message)\b/i,
  /\b(?:i|we)\s+tagged\b/i,
  /\bthe\s+(?:message|sermon|seminar|salmon|subject|topic|title)(?:\s+(?:for|of))?\s+(?:today|tonight|this\s+(?:morning|afternoon|evening|night|service))\s+(?:is|will\s+be)\b/i,
];
/** A plainer cue: often the title, often not ("I want to talk about my experience in the bank"). */
const WEAK: RegExp[] = [
  // "We'll be looking at wonders of spiritual authority" (Shiloh, 2026-12-08), "I want to look at…", "let's look at…".
  /\b(?:(?:we|i)(?:'ll|\s+will|\s+shall)\s+be\s+looking\s+at|(?:we|i)(?:'re|\s+are|\s+am|'m)\s+going\s+to\s+look\s+at|(?:i|we)\s+want\s+to\s+look\s+at|let's\s+look\s+at)\b/i,
  // "…as we talk about cultivating a grateful heart" (New Heritage, 2026-11-29), "to talk to you about the doctrine of revelation" (House On The Rock, 2026-12-13).
  /\b(?:as|when)\s+we\s+(?:talk|look)\s+(?:about|at)\b/i,
  /\bto\s+(?:talk|speak|share|preach)\s+(?:to|with)\s+(?:you|us)\s+(?:on|about)\b/i,
  // "The topic is only one life", but "the message is one: go ye into the world…" (Elevation Church, 2026-11-29).
  /\bthe\s+(?:message|sermon|subject|topic|title)\s+(?:is|will\s+be)\b/i,
  // "This morning I will talk about developing capacity to lead through uncertainty."
  /\b(?:i|we)\s+(?:want\s+to|wanna|would\s+like\s+to|will|shall|am\s+going\s+to|'m\s+going\s+to|'m\s+gonna|am\s+gonna|'ll)\s+(?:talk|speak|preach|minister|share|teach)(?:\s+(?:to\s+you|with\s+you|to\s+us|this\s+morning|today|tonight))?\s+(?:on|about)\b/i,
  // "Today we look at unlocking the power…", "this morning we're looking at…".
  /\b(?:today|tonight|this\s+(?:morning|afternoon|evening))\s*,?\s+(?:we|i)(?:'re|\s+are|\s+am|'m)?\s+(?:look|looking|talking|speaking)\s+(?:at|about|on)\b/i,
];
/**
 * The wide net: a sentence with "titled", "title", "topic" or "theme" in it
 * that no cue above fits ("So today's seminar is titled…", when "sermon" was
 * misheard). It goes to the AI like a plain cue: up by itself only when said
 * twice, else a card. A title is never lost for want of the exact words.
 */
const WIDE = /\b(?:titled|entitled|the\s+title|title\s+of|topic|theme|subject\s+matter)\b/i;

/** "Titled" said of something other than the sermon, in the words just before or after the cue. */
const NOT_SERMON = /\b(?:song|songs|hymn|hymns|chorus|choir|book|books|album|video|film|movie|programme|program|conference|event|testimony|testimonies|poem|play|drama|anthem|tune|crusade|camp|retreat|concert|theme\s+for\s+(?:this|next|the)\s+year)\b/i;
/**
 * Another meeting's topic, in the announcements: "The mid week service will
 * hold on Wednesday at six PM, and the topic is how to attract divine
 * visitation" (New Heritage, 2026-12-06 and 12-13).
 */
const OTHER_MEETING = /\b(?:mid\s*-?\s*week|next\s+(?:week|sunday|service|month)|will\s+(?:hold|be\s+holding)|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|announcements?|vigil|bible\s+study|prayer\s+meeting)\b/i;
/** "Entitled to…": a right, not a title. */
const ENTITLED_TO = /\bentitled\s+to\b/i;

/** How long to listen after the cue for the title itself. */
export const TITLE_WINDOW_MS = 8_000;
/** A title still being said waits for its sentence to end, up to this long after the cue. */
export const TITLE_MAX_MS = 20_000;
/** Enough words heard for the title, whatever the time. */
const ENOUGH_WORDS = 45;
/** The passage, if he names one, comes in this long after the title (or the title came just after it). */
export const PASSAGE_AFTER_MS = 60_000;
/** Looking back for a title missed (lookBack): about the last four minutes of speech. */
export const LOOK_BACK_CHARS = 3500;
/**
 * After a title, another title heard this much later is a new one: the
 * service's second speaker. At New Heritage (2026-11-29) the morning's Bible
 * study was "David's coronation…" and the sermon, an hour on, "Cultivating a
 * grateful heart".
 */
export const NEW_TITLE_MS = 20 * 60_000;
/** What came before the cue, for the AI: this many characters. */
const BEFORE_CHARS = 500;
/** What came before the cue, kept for the passage named just before the title ("Luke chapter 8 verse 22. And this morning I will talk about…"). */
const BEFORE_PASSAGE_CHARS = 250;

export interface HeardTitle {
  /** The cue and the words after it, for the AI. */
  text: string;
  /** What the preacher said just before the cue. */
  before: string;
  /** A cue that names the title outright ("titled", "my subject this morning is"). */
  strong: boolean;
  /** When the cue was heard (ms). */
  at: number;
}

interface Cue {
  start: number;
  strong: boolean;
}

/** The title cue in a stretch of speech, if any. */
export function findTitleCue(text: string, before = ""): Cue | null {
  const hit = (list: RegExp[], strong: boolean): Cue | null => {
    for (const re of list) {
      const m = re.exec(text);
      if (!m) continue;
      const near = text.slice(Math.max(0, m.index - 60), m.index + m[0].length + 25);
      // Words that suggest it isn't the sermon (a song, a testimony, the midweek service, "entitled
      // to…") never throw the sentence away: one word may be misheard ("today's seminar is titled…"
      // was "sermon"). It goes to the AI as a plain cue, which can't go up on its own words once.
      const doubt =
        ENTITLED_TO.test(text.slice(m.index, m.index + m[0].length + 4)) || NOT_SERMON.test(near) || OTHER_MEETING.test(`${before.slice(-120)} ${text.slice(0, m.index)}`.slice(-140));
      return { start: m.index, strong: strong && !doubt };
    }
    return null;
  };
  return hit(STRONG, true) ?? hit(WEAK, false) ?? hit([WIDE], false);
}

/**
 * Hears the sermon title as it's announced. `onTitle` gets the cue and the
 * words after it once he's finished saying it; `onPassage` gets what was said
 * around it (the minute after, and just before), for the passage named with it
 * (titlePassage).
 */
export class TitleTracker {
  private recent = "";
  /** The last few minutes, for looking back (lookBack). */
  private log = "";
  private open: { at: number; strong: boolean; words: string[]; ended: boolean; before: string } | null = null;
  private passage: { at: number; title: HeardTitle; words: string[]; before: string } | null = null;
  /** When a strong title was heard: weak cues after it are passed over, until NEW_TITLE_MS (another speaker's). */
  private titled = -Infinity;

  constructor(
    private onTitle: (t: HeardTitle) => void,
    /** What he said from the cue to a minute after it (`after`), and just before the cue (`before`). */
    private onPassage: (t: HeardTitle, after: string, before: string) => void = () => {},
  ) {}

  /** A new service: nothing carried over. */
  reset() {
    this.recent = "";
    this.log = "";
    this.open = null;
    this.passage = null;
    this.titled = -Infinity;
  }

  /**
   * The last few minutes of speech, for one last look for a title announced in
   * words no cue fits, once the first sermon point is heard and none was
   * found (the console asks the AI; what it finds waits on a card).
   */
  lookBack(): string {
    return this.log.trim();
  }

  /** A finished stretch of speech. */
  heard(text: string, now: number) {
    const clean = text.replace(/\s+/g, " ").trim();
    if (!clean) return;
    if (this.passage) this.passage.words.push(...clean.split(" "));
    if (this.open) {
      this.open.words.push(...clean.split(" "));
      this.open.ended = /[.!?]["')\]]?$/.test(clean);
    } else {
      const cue = findTitleCue(clean, this.recent);
      if (cue && (cue.strong || now - this.titled >= NEW_TITLE_MS)) {
        const said = clean.slice(cue.start);
        const before = `${this.recent} ${clean.slice(0, cue.start)}`.trim();
        this.open = { at: now, strong: cue.strong, words: said.split(" "), ended: /[.!?]["')\]]?$/.test(clean) && said.split(" ").length > 6, before };
      }
    }
    this.recent = `${this.recent} ${clean}`.slice(-BEFORE_CHARS * 2);
    this.log = `${this.log} ${clean}`.slice(-LOOK_BACK_CHARS);
    this.tick(now);
  }

  tick(now: number) {
    const o = this.open;
    if (o) {
      const waited = now - o.at;
      if ((waited >= TITLE_WINDOW_MS && (o.ended || waited >= TITLE_MAX_MS)) || o.words.length >= ENOUGH_WORDS) {
        this.open = null;
        if (o.strong) this.titled = o.at;
        const t: HeardTitle = { text: o.words.join(" "), before: o.before.slice(-BEFORE_CHARS), strong: o.strong, at: o.at };
        this.onTitle(t);
        this.passage = { at: o.at, title: t, words: [...o.words], before: o.before.slice(-BEFORE_PASSAGE_CHARS) };
      }
    }
    const p = this.passage;
    if (p && now - p.at >= PASSAGE_AFTER_MS) {
      this.passage = null;
      this.onPassage(p.title, p.words.join(" "), p.before);
    }
  }
}

/** The most passages stacked at the bottom of the title. */
export const MAX_PASSAGES = 3;

/**
 * The passages named with the title, in the order said: "I've titled this
 * blessed to be a blessing. I love to read from Genesis 12 from verse 1 to
 * 3." Those said after the title (else just before it), up to three,
 * stacked on the screen. A chapter and verse; a chapter alone only when
 * said plainly ("2 Samuel 5"), and not when the same book has a verse:
 * "Deuteronomy chapter two, chapter eight. Deuteronomy eight two" is
 * Deuteronomy 8:2 (Harvesting Faith, 2026-11-15). One per chapter: reading
 * on through it ("verse four…") isn't another passage. "The book of Acts"
 * alone is none.
 */
export function titlePassages(after: string, before: string, shape: BibleShape): string[] {
  const pick = (text: string) => {
    const ds = text ? detect(text, shape, {}).detections.filter((d) => d.kind === "explicit" && (d.ref.verseStart !== undefined ? d.confidence >= 0.6 : d.confidence >= 0.8)) : [];
    const withVerse = new Set(ds.filter((d) => d.ref.verseStart !== undefined).map((d) => d.ref.book));
    const out: string[] = [];
    const seen = new Set<string>();
    for (const d of ds) {
      if (d.ref.verseStart === undefined && withVerse.has(d.ref.book)) continue;
      const chapter = `${d.ref.book}.${d.ref.chapter}`;
      if (seen.has(chapter)) continue;
      seen.add(chapter);
      out.push(formatRef(d.ref));
    }
    return out.slice(0, MAX_PASSAGES);
  };
  const said = pick(after);
  return said.length ? said : pick(before);
}

/** The first passage named with the title (titlePassages). */
export function titlePassage(after: string, before: string, shape: BibleShape): string {
  return titlePassages(after, before, shape)[0] ?? "";
}

/**
 * The passages the operator typed on the title's card, a ";" between them:
 * each written out as a reference when it reads as one ("gen 12 1-3" is
 * "Genesis 12:1-3"), else kept as typed. Up to three.
 */
export function typedPassages(typed: string, shape: BibleShape | null): string[] {
  return typed
    .split(";")
    .map((x) => x.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .map((x) => {
      const ref = shape ? parseSearch(x, shape, {}) : null;
      return (ref ? formatRef(ref) : x).slice(0, 40);
    })
    .slice(0, MAX_PASSAGES);
}
