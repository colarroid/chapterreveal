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

import { BOOKS } from "@/lib/scripture/books";
import { detect, formatRef, parseSearch, type BibleShape } from "@/lib/scripture/parser";
import type { ServicePart } from "./service-part";

/** The Bible's books by name, for "we're going to look at Psalm 30" (not a title). */
const BOOK_NAMES = [...new Set(BOOKS.filter((b) => !b.commonWord && !b.deutero).flatMap((b) => b.spoken))].join("|");

/**
 * "And today, my sermon just changed right now. And I want to call it the
 * goodness of God that comes when you follow him" (Hope Nation, 2026-10-25):
 * strong with the sermon named just before, else a plain cue ("I want to call
 * this as a note of warning"). Not "I call it…", "we call it…": said of anything.
 */
const CALL_IT = /\b(?:i|we)\s+(?:want\s+to|would\s+like\s+to|am\s+going\s+to|'m\s+going\s+to)\s+call\s+(?:it|this|this\s+message|today's\s+message)\b/i;
/** The sermon named, for CALL_IT. */
const SERMON_NAMED = /\b(?:sermon|seminar|salmon|message|teaching)\b/i;

/** A cue that names the title outright ("titled", "the title of my message"). */
const STRONG: RegExp[] = [
  // "I titled this…", "we titled this…", "a subject I've titled…", "what I titled The Pursuit".
  /\b(?:i|we|i've|we've|i have|we have)\s+(?:titled|entitled)\b/i,
  // "A message that's titled…", "Message entitled, have you received?".
  /\b(?:message|sermon|seminar|salmon|teaching|word|subject|topic|talk|study)\s+(?:that's\s+|that\s+is\s+|which\s+is\s+|is\s+)?(?:titled|entitled)\b/i,
  // "…a message called…": not "a word called salvation" or "a study called Search Scripture" (City of Christ, RCCG The Oasis).
  /\b(?:message|sermon|seminar|salmon|teaching|subject|topic)\s+(?:that's\s+|that\s+is\s+|which\s+is\s+|is\s+)?called\b/i,
  // "Titled today's message a heart that remembers."
  /\btitled\s+(?:today's|this|the|my)\s+(?:message|sermon|seminar|salmon|word|teaching)\b/i,
  // "The title of my sermon is…", "the title of this short word…", "the title of today's message".
  /\bthe\s+title\s+of\s+(?:my|the|this|today's|our|tonight's|this\s+morning's)\s+(?:short\s+)?(?:message|sermon|seminar|salmon|teaching|word|talk|discourse|exhortation)\b/i,
  // "So the title that God gave us for this crossover is a shift" (City of Christ, 2026-12-31: missed).
  /\b(?:the|our|my)\s+(?:title|topic|message)\s+(?:that\s+)?(?:god|the\s+lord|he|the\s+holy\s+(?:spirit|ghost))\s+(?:has\s+|have\s+)?(?:gave|given|laid|dropped|put)\s+(?:to\s+)?(?:me|us|on\s+my\s+heart|in\s+my\s+heart)(?:\s+(?:for|this|today|tonight)(?:\s+(?!is\b)\w+){0,3})?/i,
  // "My subject this morning is…", "our topic for this morning is…".
  /\b(?:my|our|today's|tonight's|this\s+morning's)\s+(?:message|sermon|seminar|salmon|subject|topic|title)(?:\s+(?:for|of))?(?:\s+(?:today|tonight|this\s+(?:morning|afternoon|evening|night|service)))?\s+(?:is|will\s+be)\b/i,
  // "Something I tagged, the mind of Christ…" (Hope Nation, 2026-11-29).
  /\bi\s+tagged\b/i,
  // "The message this morning is…": with "the", only with the day said.
  /\bthe\s+(?:message|sermon|seminar|salmon|subject|topic|title)(?:\s+(?:for|of))?\s+(?:today|tonight|this\s+(?:morning|afternoon|evening|night|service))\s+(?:is|will\s+be)\b/i,
];
/**
 * A plainer cue: often the title, often not ("I want to talk about my
 * experience in the bank"). Each from the way a title was said in our
 * churches' services and shared sermons (2026-10 to 2026-12).
 */
const WEAK: RegExp[] = [
  // "We'll be looking at wonders of spiritual authority" (Shiloh), "I want (us) to look at the mind of witchcraft".
  // Not "let's look at" (a passage or a slide, every time), nor "we're looking at" alone (said all through a sermon).
  /\b(?:(?:we|i)(?:'ll|\s+will|\s+shall)\s+be\s+looking\s+at|(?:we|i)(?:'re|\s+are|\s+am|'m)\s+(?:going\s+to|gonna)\s+look\s+at|(?:i|we)\s+want\s+(?:us\s+)?to\s+look\s+at)\b/i,
  // "…as we talk about cultivating a grateful heart" (New Heritage, 2026-11-29).
  /\bas\s+we\s+(?:talk|look)\s+(?:about|at)\b/i,
  // "…to talk to you about the doctrine of revelation" (House On The Rock, 2026-12-13).
  /\bto\s+(?:talk|speak|share|preach)\s+(?:to|with)\s+(?:you|us)\s+(?:on|about)\b/i,
  // "The topic is only one life", but "the message is one: go ye into the world…" (Elevation Church, 2026-11-29).
  /\bthe\s+(?:message|sermon|subject|topic|title)\s+(?:is|will\s+be)\b/i,
  // "This morning I will talk about developing capacity…", "I want us to talk about the misconception of power and authority" (Habitat, 2026-11-11).
  /\b(?:i|we)\s+(?:want\s+(?:us\s+)?to|wanna|would\s+like\s+(?:us\s+)?to|will|shall|am\s+going\s+to|'m\s+going\s+to|'m\s+gonna|am\s+gonna|'ll)\s+(?:talk|speak|preach|minister|share|teach)(?:\s+(?:to\s+you|with\s+you|to\s+us|this\s+morning|today|tonight))?\s+(?:on|about|around)\b/i,
  // "I'm talking to you about the Christian attitude", "I'm teaching on the mark of a true disciple" (Sons of God is
  // Zion, 2026-12-06), "we're going to be talking about dispelling fear" (Hope Nation, 2026-11-08). Not "I'm talking
  // about…", "we are talking about…" alone: said all through a sermon.
  /\b(?:(?:i|we)(?:'m|'re|\s+am|\s+are)\s+(?:talking|speaking)\s+(?:to|with)\s+(?:you|us)\s+(?:on|about)|(?:i|we)(?:'m|'re|\s+am|\s+are)\s+(?:teaching|preaching)\s+on|(?:(?:we|i)(?:'ll|\s+will)\s+be|(?:going|gonna)\s+(?:to\s+)?be)\s+(?:talking|speaking|teaching|preaching)(?:\s+(?:to|with)\s+(?:you|us))?\s+(?:on|about))\b/i,
  // "Today we look at unlocking the power…", "in the morning, we're looking at when God visit" (New Heritage, 2026-12-03).
  /\b(?:today|tonight|(?:this|in\s+the)\s+morning|this\s+(?:afternoon|evening))\s*,?\s+(?:we|i)(?:'re|\s+are|\s+am|'m)?\s+(?:look|looking|talking|speaking)\s+(?:at|about|on)\b/i,
  // "…receive. That's what today's teaching is about" (Sons of God is Zion, 2026-11-01): the title just before.
  /\bthat's\s+what\s+(?:today's|this|tonight's|this\s+morning's|my|our|the)\s+(?:\w+\s+)?(?:teaching|message|sermon|word)\s+is\s+(?:all\s+)?about\b/i,
  // "This is what I brought for us today. God wants you to step into the best of God" (Hope Nation, 2026-12-31).
  /\bthis\s+is\s+what\s+(?:i(?:'ve|\s+have)?|god\s+has)\s+(?:brought|got|come\s+with|came\s+with)\s+(?:for|to)\s+(?:us|you)(?:\s+(?:today|tonight|this\s+(?:morning|evening|night)))?\b/i,
  // "I want to call it…" (CALL_IT), when the sermon isn't named just before.
  CALL_IT,
  // "…a series called the making of an intercessor".
  /\bseries\s+(?:that's\s+|that\s+is\s+|which\s+is\s+|is\s+)?(?:titled|entitled|called)\b/i,
  // "Tonight we've been asked to consider the topic be ready", "we have looked at the topic counting the costs",
  // "now to our subject unlocking the supernatural…", "that takes me to the next subject matter".
  /\b(?:consider|considering|look\s+at|looking\s+at|looked\s+at|treat|treating|on)\s+the\s+(?:topic|subject)\b|\bour\s+subject\b|\bsubject\s+matter\b/i,
  // "The topic before us the righteous flourishing…", "today's bible study topic is raising Godly children",
  // "the topic of discussion today is fear", "the topic ehm called the spirit of fear".
  /\btopic\s+(?:is|was|before\s+us|for\s+(?:today|tonight|this|our)|of\s+(?:discussion|today|tonight|this|the\s+day)|(?:\w+\s+)?(?:called|titled))\b/i,
  // "The theme of this morning's word is faith that works". Not the year's or the month's theme, nor a service's.
  /\btheme\s+of\s+(?:(?:this\s+morning's|today's|tonight's|my|this|the)\s+(?:word|message|sermon|seminar|teaching)|the\s+day|today(?!'))\b/i,
  // "The title is all authority", "and that's the title, it is the heart".
  /\btitle\s+(?:is|was)\b|\bthat's\s+the\s+title\b/i,
  // Asked, and answered next: "Remember, what do I call the topic? Your star and your destiny" (City of Christ, 2026-12-20).
  /\bwhat\s+(?:do|did)\s+(?:i|we)\s+call\s+(?:the|my|our|today's)\s+(?:topic|title|message|sermon)\b|\bwhat(?:'s|\s+is|\s+was)\s+(?:the|our|my|today's)\s+(?:topic|title)\b/i,
  // "I just wanted to encourage us with a topic that looks like a sentence. It is God is always for us"
  // (City of Christ, 2026-12-20): the title in the words after.
  /\b(?:encourage|speak\s+to|minister\s+to|share\s+with)\s+(?:us|you)\s+(?:with|on)\s+(?:a|this)\s+(?:topic|title|subject|message)\b(?:\s+that\s+(?:looks|sounds|reads)\s+like\s+a\s+\w+[.,]?)?/i,
  // "The theme of the carol service is the redeemer has come" (New Heritage, 2026-12-20): a carol, Christmas or
  // Easter service's theme is its message.
  /\btheme\s+of\s+(?:the|this|our|today's|tonight's)\s+(?:carols?|choral|christmas|easter|nine\s+lessons)\s+(?:and\s+\w+\s+)?service\s+is\b/i,
  // Written down ahead of being heard (2026-12-21). "I've been asked to speak on the fertility of the soil"
  // (2026-11-29), "the Lord laid it on my heart to speak on…", "the topic given to me is…".
  /\b(?:asked|heart|led|burden(?:ed)?)\s+to\s+(?:speak|talk|teach|preach|share)\s+(?:to\s+you\s+|with\s+you\s+)?(?:on|about)\b/i,
  /\b(?:topic|title|subject)\s+(?:that\s+)?(?:(?:was\s+)?(?:given|assigned)\s+(?:to\s+)?(?:me|us)|(?:i|we)\s+(?:was|were|have\s+been|'ve\s+been)\s+(?:given|assigned))(?:\s+(?:today|this\s+morning|tonight))?\s+(?:is|was)\b/i,
  // "Let me title this message…", "I call this message…", "write this down as your title, …".
  /\b(?:let\s+me|i\s+(?:want\s+to|will|would\s+like\s+to)|i'?ll)\s+title\s+(?:this|it|my|the|today's)(?:\s+(?:message|sermon|teaching|word))?\b|\b(?:i\s+(?:call|called)|i'?m\s+calling|i've\s+called)\s+(?:this|my|today's)\s+(?:message|sermon|teaching)\b|\bas\s+(?:your|the|our)\s+(?:title|topic)\b(?!\s+(?:suggests?|says|implies|goes|of|is)\b)/i,
  // "Title of the message, …", "Message title: …", "gave me this title, …".
  /(?:^|[.!?]\s+)(?:(?:the\s+)?title\s+of\s+(?:the|this|my|today's)\s+(?:message|sermon)|(?:message|sermon)\s+(?:title|topic))\s*[,:]|\bgave\s+me\s+(?:this|the|a)\s+(?:title|topic)\b/i,
  // "We're going to be continuing our series on…" (2026-11-15), "this is part two of our series, …".
  /\b(?:continu(?:e|ing)|start(?:ing)?|conclud(?:e|ing)|begin(?:ning)?)\s+(?:with\s+)?(?:our|this|the|a|my)\s+(?:new\s+)?(?:teaching\s+|sermon\s+)?series(?:\s+(?:on|about|of))?\b|\bpart\s+(?:one|two|three|four|five|[1-9])\s+of\s+(?:our|this|the|my)\s+(?:teaching\s+|sermon\s+)?(?:series|message|teaching)\b/i,
  // "Our theme for today is…", "our discussion today is…". Not the month's or the year's theme.
  /\b(?:theme|discussion|teaching|message)\s+(?:for\s+)?(?:today|tonight|this\s+morning|this\s+evening)\s+is\b|\bfor\s+today's\s+(?:teaching|message|sermon|bible\s+study)\s*,?\s+(?:we|i)(?:'re|\s+are|'ll|\s+will|'m|\s+am)?\s+(?:be\s+)?(?:considering|looking\s+at|talking\s+about|teaching\s+on)\b/i,
];
/**
 * The wide net: "titled" or "entitled" in a sentence no cue above fits
 * ("So today's seminar is titled…", when "sermon" was misheard). It goes to
 * the AI like a plain cue. Not "entitled to…", "entitled not to…": a right.
 */
const WIDE = /\b(?:titled|entitled)\b(?!\s*(?:to|not)\b|\s*[.,?])/i;

/** "Titled" said of something other than the sermon, in the words just before or after the cue. */
const NOT_SERMON =
  /\b(?:as\s+we\s+listen|song|songs|hymn|hymns|chorus|choir|book|books|album|video|film|movie|programme|program|conference|event|testimony|testimonies|poem|play|drama|anthem|tune|crusade|camp|retreat|concert|theme\s+for\s+(?:this|next|the)\s+year)\b/i;
/**
 * Another meeting's topic, in the announcements: "The mid week service will
 * hold on Wednesday at six PM, and the topic is how to attract divine
 * visitation" (New Heritage, 2026-12-06 and 12-13). Not "next week": a
 * sermon says it too ("this week and next week I'm addressing that. And so
 * I've titled my message today conceived by the Holy Spirit", Pastor Mensa
 * Otabil).
 */
const OTHER_MEETING = /\b(?:mid\s*-?\s*week|next\s+(?:sunday|service)|will\s+(?:hold|be\s+holding)|tomorrow|announcements?|vigil)\b/i;
/**
 * The words around a plain cue that say it's the next service's topic, not
 * this one's: "…seed of gratitude. Please, let's take note of that. Let's
 * remind others and let's ask them to come early to church" (Habitat,
 * 2026-10-30); "…wheat and chaff. So let's come together. The program start,
 * the service starts by eight thirty AM" (Habitat, 2026-12-09).
 */
const ANNOUNCED =
  /\b(?:come\s+(?:early|on\s+time)|(?:here|there)\s+on\s+time|(?:service|program|programme)\s+(?:start|starts|begins)|let's\s+(?:remind|tell|invite|endeavou?r)|remind\s+(?:others|somebody|someone)|tell\s+(?:somebody|someone|others)\s+to|(?:don't|do\s+not)\s+(?:want\s+to\s+)?miss|make\s+(?:ourselves|yourselves)\s+available|mid\s*-?\s*week\s+service|will\s+(?:hold|be\s+holding)|resumption\s+time|join\s+us\s+(?:on|for|this))\b/i;
/** Words said between a cue and the title: "I want us to look at very quickly the subject…". */
const FILLER = /^(?:\s*(?:,|uh|um|ehm|er|quickly|very\s+quickly|just|now|again|first|firstly)(?=\W|$))*/i;
/**
 * A plain cue followed by nothing (the sentence ends), a passage, a slide or
 * a word that stands for something said before: "we're going to look at
 * Psalm 30", "I want to talk about it", "to speak with you about something.
 * Church…", "the message is so powerful". Not a title.
 */
const NOT_TITLE_AFTER = new RegExp(
  String.raw`^${FILLER.source.slice(1)}\s*(?:verses?\b|chapters?\b|the\s+(?:book|text|scriptures?|passage|slide|screen)\b|a\s+(?:scripture|passage|few|couple)\b|scriptures?\b|slides?\b|(?:it|this|that|these|those|them|him|her|you|me|us|some\s+of|one\s+or\s+two|my\s+(?:life|experience|story)|number\s+\w+)\b(?!\s+(?:of|is|was)\b)|something\s*(?:[.?!,]|$)|(?:so|too|not|over|done|finished|recorded)\b|very\b(?!\s+quickly)|(?:(?:first|second|third|1st|2nd|3rd|[123])\s+)?(?:${BOOK_NAMES})\b)`,
  "i",
);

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
/** The end of the last line, read with the next for a cue said over both. */
const TAIL_CHARS = 30;
/** What came before the cue, for the AI: this many characters. */
const BEFORE_CHARS = 1800;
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
  /** Where the cue's words end, from `start`: the title comes after. */
  length: number;
  strong: boolean;
  /** Only "titled" (the wide net), not a cue above. */
  wide: boolean;
}

/** The title cue in a stretch of speech, if any. */
export function findTitleCue(text: string, before = ""): Cue | null {
  const hit = (list: RegExp[], strong: boolean, wide = false): Cue | null => {
    for (const re of list) {
      const m = re.exec(text);
      if (!m) continue;
      const near = text.slice(Math.max(0, m.index - 60), m.index + m[0].length + 25);
      // Words that suggest it isn't the sermon (a song, the midweek service) never throw a strong
      // cue away: one word may be misheard ("today's seminar is titled…" was "sermon"). It goes to
      // the AI as a plain cue: up by itself only when the AI is sure it's the sermon's title.
      // (Not when the cue names the sermon itself: "…why aren't you in the choir? So today I want to preach a sermon
      // entitled Be Still and Know He is God", Phaneroo, 2026-12-13.)
      const doubt = (NOT_SERMON.test(near) && !SERMON_NAMED.test(m[0])) || OTHER_MEETING.test(`${before.slice(-120)} ${text.slice(0, m.index)}`.slice(-140));
      return {
        start: m.index,
        length: m[0].length,
        strong: strong && !doubt,
        wide,
      };
    }
    return null;
  };
  const named = CALL_IT.exec(text);
  const strongCall = named && SERMON_NAMED.test(`${before.slice(-100)} ${text.slice(0, named.index)}`.slice(-120)) ? hit([CALL_IT], true) : null;
  return hit(STRONG, true) ?? strongCall ?? hit(WEAK, false) ?? hit([WIDE], false, true);
}

/**
 * A plain cue that the words around it show isn't this sermon's title: a
 * passage or "it" after it ("we're going to look at Psalm 30"), the next
 * service's topic in the announcements, or a song, hymn or testimony
 * "titled…". Passed over without asking the AI. A strong cue only when
 * "that…" follows it.
 */
export function notTitle(cue: Cue, text: string, before: string): boolean {
  const after = text.slice(cue.length);
  // "Today's sermon is that everyone should have a relationship with Christ" (Pastor Mensa Otabil).
  if (cue.strong) return /^\s*that\b/i.test(after);
  if (NOT_TITLE_AFTER.test(after)) return true;
  // "I want to talk about." / "That's what I'm talking about?": the sentence ends. Not after "the next
  // subject matter. Are you a wheat?" (Habitat, 2026-12-13) or "…that's what today's teaching is about.",
  // where the title is the next sentence, or the last.
  if (/(?:about|on|at|around)$/i.test(text.slice(0, cue.length)) && !/^that's\s+what/i.test(text) && /^\s*(?:[.?!]|$)/.test(after.replace(FILLER, ""))) return true;
  if (cue.wide && /^\s*(?:to|not)\b/i.test(after)) return true;
  if (ANNOUNCED.test(`${before.slice(-150)} ${text.slice(0, 250)}`)) return true;
  return cue.wide && NOT_SERMON.test(`${before.slice(-150)} ${text.slice(0, cue.length + 120)}`);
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
  private open: {
    at: number;
    cue: Cue;
    words: string[];
    ended: boolean;
    before: string;
    /** The part of the service it was said in (service-part.ts). */
    part: ServicePart;
  } | null = null;
  private passage: {
    at: number;
    title: HeardTitle;
    words: string[];
    before: string;
  } | null = null;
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
  heard(text: string, now: number, part: ServicePart = "sermon") {
    const clean = text.replace(/\s+/g, " ").trim();
    if (!clean) return;
    if (this.passage) this.passage.words.push(...clean.split(" "));
    // A cue can run over two lines ("…I want us to" / "talk about the misconception of power and
    // authority", Habitat, 2026-11-11): the end of the last line is read with this one.
    const tail = this.recent.slice(-TAIL_CHARS).replace(/^\S*\s/, "");
    const joined = tail ? `${tail} ${clean}` : clean;
    let cue = findTitleCue(joined, this.recent);
    let said = cue ? joined.slice(cue.start) : "";
    if (cue && cue.start + cue.length <= joined.length - clean.length) {
      cue = findTitleCue(clean, this.recent);
      said = cue ? clean.slice(cue.start) : "";
    }
    // A plain cue still listening gives way to a strong one: "…the theme of Christmas is the
    // incarnation… And so I've titled my message today conceived by the Holy Spirit".
    if (this.open && !this.open.cue.strong && cue?.strong) this.open = null;
    if (this.open) {
      this.open.words.push(...clean.split(" "));
      this.open.ended = /[.!?]["')\]]?$/.test(clean);
    } else if (cue && (cue.strong || now - this.titled >= NEW_TITLE_MS)) {
      const before = `${this.recent} ${clean.slice(0, Math.max(0, clean.length - said.length))}`.trim();
      this.open = {
        at: now,
        cue,
        words: said.split(" "),
        ended: /[.!?]["')\]]?$/.test(clean) && said.split(" ").length > 6,
        before,
        part,
      };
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
        const text = o.words.join(" ");
        // In a testimony, the offering, the altar call or the announcements ("This testimony is from Valerie and is
        // titled God's faithfulness", "our stage play titled Shift"): a plain cue isn't the sermon's title, and a clear
        // one goes to the AI as a plain one, never up on its own.
        const outside = o.part !== "sermon";
        if (!(outside && !o.cue.strong) && !notTitle(o.cue, text, o.before)) {
          const strong = o.cue.strong && !outside;
          if (strong) this.titled = o.at;
          const t: HeardTitle = {
            text,
            before: o.before.slice(-BEFORE_CHARS),
            strong,
            at: o.at,
          };
          this.onTitle(t);
          this.passage = {
            at: o.at,
            title: t,
            words: [...o.words],
            before: o.before.slice(-BEFORE_PASSAGE_CHARS),
          };
        }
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
