// Points a preacher numbers out loud: "Pillar number one, the world's
// pattern. Money as master." Heard from the finished sentences of the
// transcript; the words after each one go to the AI for a short title
// (api/sermons/point), and the operator puts it on screen.
//
// A real sermon (Hope Nation, 2026-11-08) said "Pillar number one" twice,
// "Pillar number five. No, pillar number four", and "The fifth is the
// renewed mind on ability", alongside asides like "number one, your father
// knows" and "the first one is for your tithe": all handled here or by the AI.

import { BOOKS } from "@/lib/scripture/books";
import type { ServicePart } from "./service-part";

/** The Bible's books by name ("James four verse seven" is a passage, not a point). */
const BOOK_NAMES = [...new Set(BOOKS.filter((b) => !b.commonWord && !b.deutero).flatMap((b) => b.spoken))].join("|");
/** Every book, with those that are also names or words ("James", "Job"): only when "verse" or "chapter" follows. */
const ALL_BOOK_NAMES = [...new Set(BOOKS.filter((b) => !b.deutero).flatMap((b) => b.spoken))].join("|");
/** The books said with a number before them: "Second Timothy", "First John" are passages, not a second or first point. */
const NUMBERED_BOOKS = [...new Set(BOOKS.filter((b) => b.ordinal).flatMap((b) => b.spoken))].join("|");

// The words preachers number their points with: "Pillar number one", "Key
// three", "the second nugget"… Each shows as itself ("Key 3"), except the
// plain ones ("the second thing"), which show as "Point". No book of the
// Bible here: "Mark one" or "Revelation one" is scripture, not a point.
const NOUNS = [
  // "Key point" is a point, not a key: before "key" so it matches first.
  "key point", "main point",
  "pillar", "point", "principle", "lesson", "key", "step", "truth", "secret", "reason", "law", "pointer", "nugget", "insight",
  "thing", "factor", "way", "rule", "habit", "sign", "area", "dimension", "level", "stage", "phase", "quality", "benefit",
  "mystery", "strategy", "instruction", "pillar", "fact",
  // "The second season the Lord revealed to me is…" (Joshua Selman: five prophetic seasons, numbered as points).
  "season",
  // "So the first aspect of the psychology of witchcraft is an evil expectation" (Amazing Love Church, 2026-12-12).
  "aspect",
  // "The second weapon is worship and praise" (Phaneroo, 2026-12-13).
  "weapon",
  // Written down ahead of being heard (2026-12-21). Not "category", "type" or "purpose": inside a point far more
  // often than a point, and over 153 services they hid seven real ones.
  "ingredient", "enemy", "attribute", "requirement", "condition", "element", "component",
  "hindrance", "responsibility",
  // "The very first reminder I wanna share this morning is that God loves you" (New Heritage, 2026-12-25).
  "reminder",
];
const AS_POINT = new Set(["thing", "factor", "way", "area", "pointer", "dimension", "level", "stage", "phase", "quality", "benefit", "sign", "fact", "season", "aspect", "weapon", "ingredient", "enemy", "attribute", "requirement", "condition", "element", "component", "hindrance", "responsibility", "reminder"]);
const NUMBERS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};
const ORDINALS: Record<string, number> = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12,
};
const ADVERBS: Record<string, number> = { firstly: 1, secondly: 2, thirdly: 3, fourthly: 4, fifthly: 5, sixthly: 6, seventhly: 7 };
const NOUN = `(${[...new Set(NOUNS)].join("|")})s?`;
/** One noun, not several: "the first step", never "taking first steps". */
const NOUN_ONE = `(${[...new Set(NOUNS)].join("|")})`;
/** Number words, for "five point two" (a decimal, not a point); "o point five" too ("zero" as heard). */
// ("…the answer is fifteen point two seven", a maths class: Hope Nation, 2026-12.)
const NUMBER_WORD = String.raw`(?:\d+|zero|o|oh|nought|naught|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)`;
/** After the number, an amount: "point five billion" is a sum (The Hope Nation Church, 2026-11-29, "o point five billion"). */
const AMOUNT = String.raw`(?:billion|million|thousand|hundred|percent|per\s+cent|naira|dollars?|pounds?|kilos?|litres?|liters?)`;
const NUM = `(${Object.keys(NUMBERS).join("|")}|\\d{1,2})`;
const ORD = `(${Object.keys(ORDINALS).join("|")})`;
/** The start of a sentence, or of the stretch heard. */
const START = String.raw`(?:^|[.!?:;]\s+)`;

/**
 * "Pillar number one", "point two", "principle 3". Not "at this point,
 * one…", and not a decimal: "zero point three seconds", "five point two"
 * (setup sessions at Grace Assembly and Habitat).
 */
const NAMED = new RegExp(
  `(?<!\\b(?:this|that|a|which|what|some|any|every|no|turning|boiling|main|from)\\s+)(?<!\\b${NUMBER_WORD}\\s+)\\b${NOUN}\\s+(?:number\\s+|no\\.?\\s+)?${NUM}\\b(?!\\s+point\\b)(?!\\s+${AMOUNT}\\b)`,
  "gi",
);
/**
 * "The third point", "my second principle", "the second thing": one noun,
 * starting a sentence or after "the", "my"… Not "taking first steps"
 * (Sons of God is Zion, 2026-11-15).
 */
const ORDINAL = new RegExp(
  // "First first first thing you have to understand": a stammer counts as a start.
  // ("So your first point of organizing your life is…": Peter Alabi, 2026-11.)
  `(?:^|[.!?,:;]\\s+|\\b(?:the|my|our|your|his|her|this|that|a|and|so|now)\\s+(?:very\\s+)?|\\b(?:${Object.keys(ORDINALS).join("|")})\\s+)${ORD}\\s+${NOUN_ONE}\\b`,
  "gi",
);
/** "The third ways by which you can secure that which you have found is…" (The Habitat Church, 2026-12-27, point three missed): only as the next point. */
const ORDINAL_PLURAL = new RegExp(`\\b(?:the|my|our)\\s+(second|third|fourth|fifth|sixth|seventh)\\s+${NOUN_ONE}s\\b`, "gi");
/** "Finally. You still marry somebody…" (Sons of God is Zion, 2026-12-27): an exclamation, not the last of a list of one. */
const FINALLY_ALONE = /^\W*(?:(?:and|so|now|okay|alright)\W+)?finally\s*[.!]/i;
/** "Number one, faith comes by hearing." Only starting a sentence: not "…an economy that number one, your father knows". */
const NUMBER_FIRST = new RegExp(`${START}number\\s+${NUM}\\b`, "gi");
/**
 * "So number one, we must guard our hearts" (the stress test, 2026-12-19): a list starting after "so", "now",
 * "okay". Only one: "So number five, you know what I mean" is talk; the next number after a lead-in is NUMBER_LEAD's.
 */
const NUMBER_ONE_LEAD = new RegExp(`${START}(?:so|now|okay|alright|well)[,\\s]+number\\s+(one|1)\\b`, "gi");
/**
 * A number misheard after "number": "Number to, …", "Number tree, …", "Number for, …" (found by the stress test,
 * 2026-12-19: the speech recogniser writes them so). Only as the next point of a set already being numbered.
 */
// ("Number name, the prosperity of your life", his ninth: New Heritage, 2026-12-31.)
const MISHEARD_NUMBERS: Record<string, number> = { to: 2, too: 2, tree: 3, for: 4, fore: 4, name: 9 };
const NUMBER_MISHEARD = new RegExp(`${START}(?:(?:and|then|so|now|okay|alright)[,\\s]+)?number\\s+(${Object.keys(MISHEARD_NUMBERS).join("|")})\\b(?=\\s*[,.:;]|\\s+(?:we|you|is|the)\\b)`, "gi");
/** And after a word points are numbered with: "Point number to, …", "Key number tree, …". */
const NAMED_MISHEARD = new RegExp(`\\b${NOUN_ONE}\\s+number\\s+(${Object.keys(MISHEARD_NUMBERS).join("|")})\\b(?=\\s*[,.:;]|\\s+(?:we|you|is|the)\\b)`, "gi");
/**
 * "Then number three, because prayer must…", "And number two…" (Habitat,
 * 2026-11-08): after a word that leads in, only as the next point.
 */
const NUMBER_LEAD = new RegExp(`(?:^|[.!?:;,]\\s+)(?:and|then|so|now|okay|alright)\\s+number\\s+${NUM}\\b`, "gi");
/**
 * "Write this down, number one, …", "Let's move on to number two, …", "That brings me to number three":
 * a word that leads the church to the next point. A two or more only as the next of a set.
 */
const LEADIN = String.raw`\b(?:(?:write|note|take|mark)\s+(?:this|that|it|these)\s+down|(?:please\s+)?note\s+(?:this|that)|take\s+note|(?:start|begin)\s+(?:with|from)|(?:move|go|moving|going)\s+(?:on\s+|over\s+|straight\s+)?to|brings\s+(?:me|us)\s+to)\s*[,.:]?\s+(?:the\s+)?number\s+`;
const NUMBER_LEADIN = new RegExp(String.raw`${LEADIN}${NUM}\b(?!\s+(?:is\s+taken|on\s+(?:the|your)))`, "gi");
/** …its number misheard, as NUMBER_MISHEARD: "Write this down, number to, …". */
const LEADIN_MISHEARD = new RegExp(String.raw`${LEADIN}(${Object.keys(MISHEARD_NUMBERS).join("|")})\b(?=\s*[,.:;]|\s+(?:we|you|is|the)\b)`, "gi");
/** "No. 1, …", "No. 2: …", as some speech recognisers write it. */
const NO_DOT = new RegExp(String.raw`${START}(?:(?:and|so|now)\s+)?no\.\s?([1-9]|1[0-2])\b(?=\s*[,.:;]|\s+[a-z])`, "gi");
/** "Firstly…", "Secondly…", starting a sentence. */
// ("And secondly…", "So firstly…": with the word that leads in. Not "then": "…is unlimited. Then secondly, our time
// here is irreversible" was a point's own list at Habitat, 2026-12-09.)
const ADVERB = new RegExp(`${START}(?:(?:and|so|now|okay|alright)[,\\s]+)?(${Object.keys(ADVERBS).join("|")})\\b`, "gi");
/** "The first one, uh, is…": a filler between the signpost's words. */
const FILL = String.raw`(?:,?\s+(?:uh|um|ehm|er|ah)\b,?)?`;
/**
 * The number alone, its "number" dropped: "Five, gratitude changes our perspective." after point 4 (Habitat,
 * 2026-12-23). Only starting a line, with a pause, with a capital ("five, about five thousand men" ends the line
 * before), and only the next point; never counting ("five, six…").
 */
const NUMBER_ALONE = new RegExp(`^\\W*${NUM},\\s+(?!(?:${Object.keys(NUMBERS).join("|")}|\\d+)\\b)(?=(?:[a-z']+\\s+){2})`, "gi");
/** "The fifth is…", once the preacher has started a series. */
const BARE = new RegExp(`\\bthe\\s+${ORD}\\s+(?:one${FILL}\\s+)?is\\b`, "gi");
/**
 * "The second one, imaginations and arguments" (Hope Nation, 2026-11-15),
 * once a series has started: with the pause after it, as a signpost. Not
 * "the second one jumped inside", in a story (Harvesting Faith, same day).
 */
const ORDINAL_ONE = new RegExp(`\\bthe\\s+${ORD}\\s+one\\s*(?:[,:]|(?=\\s+(?:which|that|shall\\s+be|will\\s+be|is\\s+called)\\b))`, "gi");
/**
 * "Our first lesson says… Our second question says, how does Jesus' birth… Our third lesson says"
 * (New Heritage, 2026-12-20): the next of a series read out, whatever it's called this time.
 */
const OUR_SAYS = new RegExp(`\\bour\\s+${ORD}\\s+[a-z]+\\s+says\\b`, "gi");
/**
 * "Let's go to the second one because I'm short of time" (Hope Nation, 2026-12-20), once a
 * series has started: moving on to the next point.
 */
const GO_TO = new RegExp(`\\b(?:let'?s|let\\s+us|we\\s+(?:now\\s+)?(?:go|move))\\s+(?:go\\s+|move\\s+|look\\s+|come\\s+)?(?:on\\s+)?(?:to|at)\\s+the\\s+${ORD}\\s+(?:one|${NOUN_ONE})\\b`, "gi");
/**
 * "The first one is putting Jesus first." (Habitat, 2026-11-01), starting
 * a sentence: a list beginning, before any series. Never during talk of
 * giving ("The first one is for your tithe").
 */
const FIRST_ONE = new RegExp(`${START}(?:(?:and|so|now)\\s+)?the\\s+first\\s+one${FILL}\\s+is\\b`, "gi");
/**
 * "Lastly…", "Finally…", "The last one is…", "My last point is…", "Last but
 * not least…", starting a sentence, once a series has started: the point
 * after the last one. ("The last one is, put your eyes on the finish line":
 * point five, The Hope Nation Church, 2026-11-29.)
 */
const LAST = new RegExp(
  // ("And then the final thing you must do…": Celebration Church, 2026-12-13. Not "…then lastly is accountability. The
  // first one is…", a run-through: Habitat, 2026-12-09.)
  `${START}(?:(?:(?:and|so|now|okay|alright)[,\\s]+)?(lastly|finally|last but not least|the (?:last|final) one is|(?:the )?(?:last|final) (?:point|one|thing)[,:])|(?:(?:and|so|now|then)[,\\s]+)*(?:my|the|our) (?:last|final) ${NOUN_ONE}\\b)`,
  "gi",
);

/**
 * "And the next thing is there will be instructions on consecration"
 * (Celebration Church, 2026-12-13), once points are being numbered: the next
 * one. Not "the next thing you will see is a hamper", in a story: only a
 * thing that "is", or that he wants to say.
 */
// ("Okay. Another point is the place of…", 2026-12-16; "let's move on to the next point, posture of the heart",
// 2026-11-18; "My next point is…". Not "another thing is", as often inside a point as a new one.)
const NEXT_ONE = new RegExp(
  `${START}(?:(?:and|so|now|then|okay)[,\\s]+)*(?:(?:the|my|our)\\s+next\\s+(?:one|${NOUN_ONE})\\s+(?:is|i\\s+want\\s+to)|another\\s+(?:point|key|principle|lesson|reminder)\\s+(?:(?:[a-z]+\\s+){1,3}?)?is)\\b|${START}(?:(?:and|so|now|then|okay)[,\\s]+)*the\\s+next\\s+(?:one|point),(?=\\s+(?!uh|um|please)[a-z]+\\s+[a-z])|\\b(?:move|go|moving|going)\\s+(?:on\\s+)?to\\s+(?:the|my|our)\\s+next\\s+(?:point|key|principle|lesson|step)\\b`,
  "gi",
);
/**
 * The next point named straight after the first: "Second one is…",
 * "secondly…", "number two…", "the second thing…".
 */
const NEXT_NAMED = new RegExp(
  `\\b(?:secondly\\b|number\\s+two\\b|(?:the\\s+)?second\\s+(?:one|${NOUN_ONE})\\s+(?:is|are|was)\\b|(?:the\\s+)?second\\s+(?:one|${NOUN_ONE})\\s*[,:])`,
  "i",
);
/**
 * Words that only sound like a signpost: "Second Timothy chapter one", "First
 * John three seven" (a passage); "take the first step" (City of Christ,
 * Sons of God is Zion, Pastor Dolapo Lawal); "Finally, brethren, whatsoever
 * things are…" (Philippians 4:8, read out); "first thing tomorrow morning".
 */
const NOT_A_SIGNPOST = new RegExp(
  String.raw`\b(?:first|second|third|1st|2nd|3rd)\s+(?:${NUMBERED_BOOKS})\b|\b(?:take|takes|took|taking)\s+(?:the|a|your|that)\s+first\s+step\b|\b(?:finally|lastly)\s*,?\s+(?:my\s+)?(?:beloved\s+)?brethren\b|\bfirst\s+thing\s+(?:tomorrow|in\s+the\s+morning|this\s+morning|we\s+(?:do|will\s+do|want\s+to\s+do)\s+(?:this|today|tonight|now))\b`,
  "gi",
);

/** A run-through names the next point soon after the first: within this many words. */
const OVERVIEW_WORDS = 30;

/** How long to listen after the signpost for the point itself. */
export const POINT_WINDOW_MS = 8_000;
/**
 * After the window, a point still being said waits for its sentence to end,
 * up to this long after the signpost. A preacher said "So the third point…
 * says, you should… one tenth of your… earnings as offering to God." over
 * eleven seconds (Grace Assembly, 2026-11-09), and the title went up as
 * "You should give one tenth of your".
 */
export const POINT_MAX_MS = 20_000;
/**
 * A point said in a whole sentence goes for its title early: once the first
 * sentence after the signpost has ended, with at least EARLY_WORDS words of
 * the point, and EARLY_MIN_MS after the signpost (a run-through names its
 * second point in the next breath). If the AI is sure of that title it goes
 * up then; if not, the point is heard out as before. Over 30 days of points
 * it took 13 s, median, from the signpost to the screen, 10.5 s of it
 * listening; the first sentence held the whole title in 50 of 55.
 */
export const EARLY_MIN_MS = 1_500;
export const EARLY_WORDS = 3;
/**
 * The next point named while one is still being heard ("Point one, this is
 * this. Point two, this is also this."): said together, they go up together,
 * on one slide. Up to this many in a group, each within POINT_WINDOW_MS of
 * the one before.
 */
export const GROUP_MAX = 5;
/** A sentence finished: it ends in a full stop, question or exclamation mark. */
const SENTENCE_END = /[.!?]["'’”)\]]*\s*$/;
/** Enough words to be sure the point was said, before the window ends early. */
const ENOUGH_WORDS = 45;
/** A series the preacher started this long ago no longer turns "the fifth is" into a point. */
const SERIES_MS = 45 * 60_000;
/** "No, pillar number four" this soon after a point went for its title takes that one back. */
const CORRECTION_MS = 20_000;
const CORRECTING = /^\W*(?:no|sorry|i mean|correction)\b/i;
/**
 * "The first point…" again this long after the last point: a new set of
 * points (a second speaker, or a new sermon in the same service), not a point
 * already shown. A test at Grace Assembly (2026-11-13) ran two talks in one
 * service, and the second one's first point was skipped as already done.
 */
export const RESTART_MS = 3 * 60_000;
/**
 * A "first" of another word in the middle of a set ("So the first lesson…"
 * after three points) waits this long for its "second": Habitat's lessons
 * (2026-11) came 5½ minutes apart.
 */
export const OTHER_FIRST_MS = 10 * 60_000;
/**
 * The offering's account numbers, read out in order ("The first account
 * number is for your tithe… The second is for our hope fund… And the third
 * is for the building projects", Hope Nation, 2026-11-15): for a minute
 * after talk of giving, a plain "the third is" isn't a point.
 */
// "Seed" only as giving ("sow a seed", "seed offering"): "It's not a seed growing, it's a harvest" in a
// sermon on the season of harvest (Joshua Selman, 2026-11) hid its second point.
const GIVING = /\b(?:accounts?|tithes?|offerings?|fund|funds|donations?|donate|bank|transfer|(?:sow|sowing|sowed)\s+(?:a\s+|your\s+|the\s+|that\s+)?seeds?|seeds?\s+(?:offering|of\s+faith))\b/i;
const GIVING_MS = 60_000;

// What isn't a sermon point though it's numbered. From 163 numbered lines in
// eight sermons labelled by hand (2026-11-29): 13 of the tracker's 30 points
// were one of these.
/**
 * A question: "What is the first thing that will happen when the heaven
 * open?" (E.A. Adeboye), "Are you ready for number two?" (Joshua Selman).
 * The point is the answer, said next with its own signpost.
 */
/**
 * A blank for the church to fill: "So the first thing they said, you shall be called was what?" …
 * "Wonderful counselor." (Hope Nation, 2026-12-20). The point is the answer, said next: not a
 * question asked about it ("What is the first thing…?").
 */
const FILL_IN = /^(?!\W*(?:(?:so|and|but|now)\s+)?(?:what|why|how|which|who|whom|where|when|is|are|do|does|did|can|could|would|will|shall)\b).*\b(?:what|who)\s*\?\s*["'”’)]*\s*$/i;
// ("Do not walk alone." is told, not asked: it kept that point waiting, Grace Assembly, 2026-12-24.)
const QUESTION = /\?\s*["'”’)]*\s*$|^\W*(?:(?:so|and|but|now)\s+)?(?:what|why|how|which|who|whom|where|when|is|are|do(?!\s+not\b)|does|did|can|could|would|will|shall)\b(?!\s+(?:is|are)\s+(?:that|this)\b)/i;
/** Words that pray, in an item said during prayer: then it's a prayer point. */
const PRAYING_WORDS = /\b(?:father|we want to|you want to|let us|let'?s pray|intercede|pray(?:ing)? (?:for|that|against)|thank you|we thank|i thank|(?:thank|glorify|worship|magnify|exalt)\s+(?:him|god|the lord|jesus)|give\s+(?:\w+\s+)?thanks|in jesus'? name|in the (?:mighty )?name of jesus|lord,|(?:let|make|give|help|open|grant|keep|don'?t let)\s+(?:me|us|my|our)|(?:your|my) (?:own )?(?:particular )?requests?)\b/i;
/** After the close, "Lord" anywhere prays too ("I am ready Lord"). */
const PRAYING_AFTER_CLOSE = /\blord\b/i;
/** "Prayer point number one…": the prayer after the sermon, not one of its points. */
const PRAYER_POINT = /\bprayer\s+points?\b/i;
/** "Number one, I said the season of the harvest.", "Like I said…": a point said again. */
const RECAP = /\b(?:i said|i've said|i have said|like i said|as i said|i've shared|i have shared|we said|recap)\b/i;
/** Service business and welcomes: "for those of you watching online", "if it's your first time", a dedication. */
const SERVICE = /\b(?:watching online|for joining us|first[- ]?timers?|(?:your|their|our) first time|welcome (?:to|all|our)|dedicat\w*|congratulat\w*|birthday|anniversary)\b/i;
/** A date or a day: "The first phase begins on the 7th of December" (a fast announced), "this Wednesday". */
const DATE = /\b\d{1,2}(?:st|nd|rd|th)?\s+(?:of\s+)?(?:january|february|march|april|may|june|july|august|september|october|november|december)\b|\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2}\b|\b(?:on|this|next|every)\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i;
/** "The second statement says…", "So the first part of the parable…": after a list announced, its items in any word. */
const ANY_ORDINAL = new RegExp(
  String.raw`(?:^\W*|[.!?]\s+)(?:(?:so|and|now|then|okay|alright)[,\s]+)?(?:the\s+)?(first|second|third|fourth|fifth|sixth|seventh)\s+(?!(?:is|was|are|were|one|of|in|on|to|that|which|who|time|times|day|thing|${NUMBERED_BOOKS})\b)([a-z]{3,})\b`,
  "i",
);
/**
 * A number of the sermon's announced list, said without a signpost's shape: "I love this number six", "For
 * number eleven,", "this is the seventh one" (New Heritage and City of
 * Christ, 2026-12-31). Only after a list announced, and only the next of it or the one after (one went unheard).
 */
const LISTED_NUMBER = new RegExp(String.raw`\b(?:for|this|this\s+is|on|to|now)\s+(?:number\s+${NUM}\b(?!\s+${AMOUNT}\b)|the\s+${ORD}\s+one\b)`, "gi");
/** A group of people or things being sorted, in a story: its "Number two, those who…" is the story's (City of Christ, 2026-12-31). */
const SORTED = /\b(?:categori[sz]ed|classified|grouped|divided|sorted)\s+(?:\w+\s+)?into\b/i;
const SORTED_MS = 45_000;
/** Not a list's noun: "there are two here", "three minutes". */
const NOT_A_LIST = /^(?:here|there|more|minutes?|hours?|days?|weeks?|months?|years?|times?|services?|of|in|that|which|who|ways?\s+to)$/i;
/**
 * A carol service's lessons are its Bible readings: "On lesson three, our bible reading will be taken from the
 * book of Isaiah", "The fifth lesson for our Carol tonight", "be ready for lesson one" (Harvesting Faith,
 * 2026-12-23: five cards of them).
 */
const READING_LESSON = /\b(?:(?:lesson|reading)\s+(?:number\s+)?\w+|(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|next|last)\s+(?:bible\s+)?(?:lesson|reading))\b/i;
const IS_READING = /\b(?:(?:bible|scripture)\s+reading|(?:will\s+be|is|be)\s+taken\s+from|taken\s+from\s+the\s+book|carols?|(?:be|get)\s+ready\s+for|read\s+by)\b/i;
/** Praying in the signpost's own sentence: "Firstly, church, we want to intercede for…". */
const PRAYER_ITEM = /\b(?:intercede|we want to pray|let us pray|let'?s pray|pray for|you want to (?:thank|pray|say|ask))\b/i;
/**
 * What a numbered item says that shows it isn't a sermon point (read over
 * 137 sermons, 2026-12-15). Each is passed over like a prayer point.
 */
const NOT_A_POINT: [RegExp, string][] = [
  // A passage, read or named: "Number one, James four verse seven", "Number five, First Corinthians ten ten"
  // (Habitat, New Heritage), "the first one is in the book of Esther chapter nine", "Lastly, we'll read Esther 9 and 22".
  [
    new RegExp(
      String.raw`^[\s,:;-]*(?:(?:is|are|was)\s+)?(?:in\s+)?(?:(?:we'll|we\s+will|let's|let\s+us|i'll|we're\s+going\s+to)\s+(?:read|look\s+at|turn\s+to)\s+)?(?:the\s+book\s+of\s+)?(?:(?:first|second|third|1st|2nd|3rd|[123])\s+)?(?:${BOOK_NAMES})\s+(?:chapter\b|\d|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)`,
      "i",
    ),
    "passage",
  ],
  // "Number one, James four verse seven" (Habitat, 2026-11-15): a book that's also a name or a word, with its verse said.
  [new RegExp(String.raw`^[\s,:;-]*(?:${ALL_BOOK_NAMES})\s+(?:\w+\s+){1,3}?(?:verse|verses|chapter)\b`, "i"), "passage"],
  // "The first thing I want to ask you this morning, whose mindset…" (Hope Nation); "Jesus wants to be what? Number one.
  // Not number two" (Sons of God is Zion): a question, a rank. "Lastly, I want you to pray" (City of Christ).
  [/^[\s,:;-]*(?:(?:i\s+want\s+to|let\s+me|i'?ll)\s+ask\b|[.?!]?\s*not\s+number\b|i\s+want\s+(?:you|us)\s+to\s+pray\b|let(?:'s|\s+us)\s+pray\b)/i, "prayer"],
  // The announcements, numbered: "Number two, announcement. There shall be a watch night service…" (DGC), "Number two, good news. Shilo 2026. The general Shilo rally … 5th December", "Number one is
  // the Shilo prayer hour which commences tomorrow … at 6 a.m. daily", "…at the link displayed" (Faith Tabernacle).
  [
    // Said as a notice ("Number three, praise the Lord. …"), or a time, a date or a web address with a meeting: not "Number
    // two, wake up at 5 a.m. and pray", nor "transformation takes place in the mind".
    /^[\s,:;-]*(?:(?:praise\s+the\s+lord|good\s+news)\s*[.!]|announcements?\b)|^(?=[\s\S]*\b(?:\d{1,2}(?::\d\d)?\s*[ap]\.?\s?m\b|\d{1,2}\s+o'?clock\b|this\s+coming\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\d{1,2}(?:st|nd|rd|th)\s+(?:of\s+)?(?:january|february|march|april|may|june|july|august|september|october|november|december)\b|www\.|\S\.com\b|\S\.org\b|links?\s+displayed\b|via\s+the\s+(?:various\s+)?links?\b))(?=[\s\S]*\b(?:service|meeting|rally|summit|programme|program|convention|conference|fellowship|prayer\s+hour|hour\s+of\s+prayer|vigil|holds?|commences|location|venue|transport|testimon\w*|registration)\b)|\bfree\s+transport\b/i,
    "notice",
  ],
  // A testimony read: "Firstly, I want to thank God for helping me pass my professional exams", "And finally, I got a new
  // car" (RCCG The Oasis, DGC), "Secondly, I want to use this medium to appreciate every member" (Habitat).
  [/^[\s,:;-]*(?:i\s+(?:also\s+)?(?:want\s+to\s+|would\s+like\s+to\s+|wish\s+to\s+)?(?:thank|appreciate|celebrate|use\s+this\s+medium|take\s+time\s+to\s+(?:thank|celebrate|appreciate))|i\s+got\s+(?:a|my)\b|(?:the\s+lord|god)\s+(?:helped|blessed|gave|healed|provided|granted)\s+(?:me|us|my)\b)/i, "testimony"],
  // The media desk, an app, an award: "Number two song. Copy it to this place" (Habitat), "Step two, tap sign and
  // create your free profile" (DGC), "the nominees are… and the winner is".
  [/\b(?:copy\s+it|paste\s+it|create\s+your\s+(?:free\s+)?(?:profile|account)|log\s*in|tap\s+(?:sign|log)|download\s+the\s+app|nominees|the\s+winner\s+is)\b/i, "notice"],
  // A decree or a thanksgiving item, out of prayer: "Number two, whoever that is supposed to remember you … I commission them",
  // "Number one, thank him because of peace that he had given you" (City of Christ).
  [/^[\s,:;-]*(?:thank\s+(?:him|god|the\s+lord|jesus)\b|say\s+father\b)|\bi\s+(?:commission|decree|declare)\s+(?:them|that|it|you|over)\b/i, "prayer"],
];
/** The end of the last line, read with the next for a signpost said over both. */
const TAIL_CHARS = 30;
/** What the preacher said before a point, sent to the AI with it: about the last two minutes. */
export const POINT_CONTEXT_CHARS = 1800;
/** Numbered announcements go on: the next items, this soon after one, are announcements too. */
const NOTICES_MS = 3 * 60_000;

/** A short set started inside a point and the main count then resumed: this long at most. */
const RESUME_MS = 20 * 60_000;
/**
 * "That's the first step.": a statement in a story, not a signpost. Never
 * with the word "point", which is only ever the sermon's: "That's the first
 * point for today. Living in Christ." (Grace Assembly, 2026-12-15).
 */
const STATEMENT_POINT = /\b(?:first|second|third|fourth|fifth|sixth|seventh|last|next)\s+point\b/i;
const STATEMENT = /\b(?:that'?s|that is|it'?s|it is|this is|was)\s+(?:\w+\s+){0,2}?(?:the|my|our)\s+(?:first|second|third|fourth|fifth|sixth|seventh|last|next)\b/i;
/**
 * Number words: a signpost followed by nothing but these is counting ("Number one, two, three…" before an altar
 * call), or a rank ("Jesus wants to be what? Number one. Number one.", Sons of God is Zion, 2026-11-29).
 */
const COUNTING = /^(?:number|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d+)$/i;
/**
 * A plain "first thing" in a story: who did it, and what they did. "The first thing God asked him is, what do
 * you have?" (Sons of God is Zion), "the first thing he saw was his hand", "the first thing that came to your
 * mind", "the first thing they will say". Not "the first thing that happened was that the Holy Spirit came
 * down": the points of a teaching (Pastor E.A. Adeboye).
 */
const IN_A_STORY = /^[\s,]*(?:that\s+|which\s+)?(?:(?:he|she|they|god|jesus|i|you|we|it|people|somebody|someone)\s+(?:\w+\s+)?(?:asked|saw|said|did|changed|noticed|heard|told|thought|will\s+say|would\s+say|wanted)|(?:came|comes?)\s+to\s+(?:your|my|his|her|their)\s+mind)\b/i;
/**
 * A list announced, and how long: "There are five prophetic seasons… write
 * them down", "So from this definition, we can have seven dimension of shift", "And God gave me twelve piece that we
 * need to travel with" (City of Christ and New Heritage, 2026-12-31), "Let me show you two scriptures", "There are three prayer
 * points", "When God increases a man, there are three things that happen".
 */
const ANNOUNCED = /\b(?:there\s+are|there's|i\s+have|i've\s+got|let\s+me\s+(?:give|show|share|tell)\s+you|(?:god|he|the\s+lord|the\s+holy\s+spirit)\s+(?:gave|has\s+given|showed|told)\s+me|we\s+(?:can|will|shall|are\s+going\s+to)\s+have)\s+(?:only\s+|just\s+)?(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|[2-9]|1[0-2])\s+(?:(?:main|key|major|important|prophetic|spiritual|different|simple|basic|quick|powerful|other|more)\s+)*([a-z]+)/i;
/** Lists that are never the sermon's points: scriptures, prayer points, examples… */
const SIDE_LIST = /^(?:scriptures?|verses?|passages?|texts?|prayers?|examples?|stories|story|testimon\w*|illustrations?|questions?|songs?|people|men|women|names|accounts?)$/i;
/** "Let me tell you what prophetic instructions are not.": a list of what it isn't. */
const NEGATIVE_LIST = /\bwhat\s+(?:\w+\s+){0,4}(?:is|are)\s+not\b/i;
/** A side list's items are passed over for this long at most. */
const SIDE_LIST_MS = 3 * 60_000;
/**
 * A list inside a point is named plainly ("there are three things that
 * happen", "two ways"); one named for what it is ("four types of
 * opportunities", "four categories of people"), a while after the last point,
 * is the sermon's next list (Bolaji Idowu, ELC 2026).
 */
const PLAIN_LIST = /^(?:thing|way|reason|step|component|part|kind|lesson|point|question)$/i;
/** A question this soon before a point is the one it answers. */
const QUESTION_BEFORE_MS = 15_000;
/** Within this long of the last point, any list announced is inside it. */
const INSIDE_POINT_MS = 2 * 60_000;
const singular = (w: string) => w.toLowerCase().replace(/(?:ies)$/, "y").replace(/(?<!s)s$/, "");

export interface HeardPoint {
  /** "Pillar 3". */
  label: string;
  series: string;
  number: number;
  /** The signpost and the words after it, for the AI. */
  text: string;
  /** Just the words after the signpost: the point as said, shown when the AI can't title it. */
  said: string;
  /**
   * A clear signpost ("Number one", "Pillar two"), not a plain phrase ("the
   * first thing…"). A plain one that starts a new set waits for the operator.
   */
  strong: boolean;
  /**
   * The first of a new set of points (a second speaker): the console clears
   * the earlier ones once the AI confirms this is a point, so an aside that
   * only sounded like "point one" never wipes the list.
   */
  restart?: boolean;
  /**
   * The first point said with the ones after it, in one breath: "The first
   * one is putting Jesus first. Second one is carrying your cross and the
   * last one is ready to sacrifice" (Habitat, 2026-11-01). They go up
   * together, on one slide.
   */
  overview?: boolean;
  /** Points said together (a group): how many were named, this one first. */
  count?: number;
  /** How the preacher announced the list it belongs to ("There are five prophetic seasons…"), for its title. */
  announced?: string;
  /** A question asked just before it, which it answers ("So why is thanksgiving important?"). */
  question?: string;
  /** When its signpost was said (it's heard out first, 8 to 20 seconds). */
  at?: number;
}

interface Cue {
  series: string;
  number: number;
  /**
   * Said as a signpost ("Number one", "Pillar two", "the third point"). A
   * plain phrase ("the first thing…", "the third is…", "finally") counts
   * only as the next point of a series, and never starts one over: on
   * 2026-11-15 "the first thing in your mind" during prayer cleared Hope
   * Nation's points, and the offering's "the third is for the building
   * projects" went for a title.
   */
  strong: boolean;
  /** Said with a number and no word of its own ("Number two"): `series` is the word of the set before. */
  unnamed?: boolean;
  /** Where in the text the signpost starts. */
  start: number;
  /** Where in the text the point's own words start. */
  end: number;
  /** "Lastly", "the last one is": the end of the set. */
  last?: boolean;
}

const words = (text: string) => text.split(/\s+/).filter(Boolean);
const toNumber = (w: string) => NUMBERS[w.toLowerCase()] ?? ORDINALS[w.toLowerCase()] ?? Number(w);
const label = (series: string, n: number) => `${series[0].toUpperCase()}${series.slice(1)} ${n}`;
const seriesOf = (noun: string) => (AS_POINT.has(noun.toLowerCase()) || /\bpoint$/i.test(noun) ? "point" : noun.toLowerCase());

/**
 * The last numbered point signposted in a sentence, if any (the first, for
 * a run-through counting up from the next point). `series` is
 * the word the preacher has been numbering with, and `lastNumber` the
 * last point heard, for "the fifth is…" and "finally…".
 */
export function findCue(said: string, series: string | null, lastNumber = 0): Cue | null {
  // Words that only sound like a signpost, blanked out (the same length, so places in the text hold).
  const text = said.replace(NOT_A_SIGNPOST, (m) => "~".repeat(m.length));
  let found = null as Cue | null;
  const all: Cue[] = [];
  const at = (s: string, n: number, end: number, start: number, strong = true, last = false, unnamed = false) => {
    // A plain phrase, once points are being numbered, only as the next one,
    // or a first, which the tracker keeps until a second shows it's a new set.
    if (!strong && lastNumber > 0 && n !== lastNumber + 1 && n !== 1) return;
    if (n < 1 || n > 12) return;
    all.push({ series: s, number: n, start, end, strong, ...(last && { last }), ...(unnamed && { unnamed }) });
    if (!found || end > found.end) found = { series: s, number: n, start, end, strong, ...(last && { last }), ...(unnamed && { unnamed }) };
  };
  const plain = series ?? "point";
  /** A number with no word of its own ("Number two"): the set's word. */
  const bare = (n: number, end: number, start: number, strong = true) => at(plain, n, end, start, strong, false, true);
  // Plain words ("the first thing you need to know") are a point only when
  // the preacher isn't numbering with another word: inside "Pillar number
  // three", they're part of the pillar.
  const fits = (noun: string) => !AS_POINT.has(noun.toLowerCase()) || !series || series === "point";
  for (const m of text.matchAll(NAMED)) if (fits(m[1])) at(seriesOf(m[1]), toNumber(m[2]), m.index + m[0].length, m.index, !AS_POINT.has(m[1].toLowerCase()));
  for (const m of text.matchAll(ORDINAL)) if (fits(m[2])) at(seriesOf(m[2]), toNumber(m[1]), m.index + m[0].length, m.index, !AS_POINT.has(m[2].toLowerCase()));
  if (lastNumber) for (const m of text.matchAll(ORDINAL_PLURAL)) if (fits(m[2])) at(seriesOf(m[2]), toNumber(m[1]), m.index + m[0].length, m.index, false);
  for (const m of text.matchAll(NUMBER_FIRST)) bare(toNumber(m[1]), m.index + m[0].length, m.index);
  for (const m of text.matchAll(NO_DOT)) bare(toNumber(m[1]), m.index + m[0].length, m.index, toNumber(m[1]) === 1);
  for (const m of text.matchAll(NUMBER_LEADIN)) if (toNumber(m[1]) === 1 || lastNumber > 0) bare(toNumber(m[1]), m.index + m[0].length, m.index, false);
  for (const m of text.matchAll(LEADIN_MISHEARD)) if (lastNumber > 0) bare(MISHEARD_NUMBERS[m[1].toLowerCase()], m.index + m[0].length, m.index, false);
  for (const m of text.matchAll(NUMBER_ONE_LEAD)) bare(1, m.index + m[0].length, m.index);
  for (const m of text.matchAll(NUMBER_LEAD)) if (lastNumber > 0) bare(toNumber(m[1]), m.index + m[0].length, m.index, false);
  for (const m of text.matchAll(NUMBER_MISHEARD)) if (lastNumber > 0) bare(MISHEARD_NUMBERS[m[1].toLowerCase()], m.index + m[0].length, m.index, false);
  for (const m of text.matchAll(NAMED_MISHEARD)) if (lastNumber > 0 && fits(m[1])) at(seriesOf(m[1]), MISHEARD_NUMBERS[m[2].toLowerCase()], m.index + m[0].length, m.index, false);
  if (!lastNumber) for (const m of text.matchAll(FIRST_ONE)) bare(1, m.index + m[0].length, m.index, false);
  // "Secondly" is as often a story's as a sermon's: like a plain phrase, only as the next point.
  for (const m of text.matchAll(ADVERB)) bare(ADVERBS[m[1].toLowerCase()], m.index + m[0].length, m.index, false);
  if (series) for (const m of text.matchAll(BARE)) at(series, toNumber(m[1]), m.index + m[0].length, m.index, false);
  if (series && lastNumber) for (const m of text.matchAll(ORDINAL_ONE)) at(series, toNumber(m[1]), m.index + m[0].length, m.index, false);
  if (series && lastNumber) for (const m of text.matchAll(GO_TO)) at(series, toNumber(m[1]), m.index + m[0].length, m.index, false);
  if (series && lastNumber) for (const m of text.matchAll(OUR_SAYS)) if (toNumber(m[1]) === lastNumber + 1) at(series, lastNumber + 1, m.index + m[0].length, m.index, false);
  if (series && lastNumber) for (const m of text.matchAll(LAST)) if (lastNumber > 1 || !FINALLY_ALONE.test(text.slice(m.index))) at(series, lastNumber + 1, m.index + m[0].length, m.index, false, true);
  if (series && lastNumber) for (const m of text.matchAll(NUMBER_ALONE)) if (/[A-Z]/.test(m[1][0]) && toNumber(m[1]) === lastNumber + 1) at(series, lastNumber + 1, m.index + m[0].length, m.index, false);
  if (series && lastNumber) for (const m of text.matchAll(NEXT_ONE)) at(series, lastNumber + 1, m.index + m[0].length, m.index, false);
  // "Number one, faith. Number two, hope. Number three, love.": counting up
  // in one breath is a run-through, from its first, not a correction to its
  // last. Only from the next point: once one is done, "…number one. Number
  // two, hope" is point two.
  const inOrder = all.sort((a, b) => a.start - b.start).filter((c, i, l) => i === 0 || c.start !== l[i - 1].start);
  if (found && inOrder.length >= 2 && (inOrder[0].number === lastNumber + 1 || inOrder[0].number === 1 && !lastNumber) && inOrder.every((c, i) => i === 0 || c.number === inOrder[i - 1].number + 1)) return inOrder[0];
  return found;
}

/**
 * The point as said, for a row the AI couldn't title: its first sentence after
 * the signpost, without a leading "is", "that" or comma, up to 20 words
 * (whole, for the operator to trim: it never goes up by itself).
 */
export function pointWords(said: string): string {
  const first = said.replace(/^[\s,:;-]*(?:(?:you\s+need\s+to\s+know\s+)?(?:is|are|was|says?)\b)?[\s,:;-]*(?:that\b)?[\s,:;-]*/i, "").split(/(?<=[.!?])\s/)[0] ?? "";
  const w = words(first.replace(/[.!?]+$/, ""));
  const t = w.slice(0, 20).join(" ") + (w.length > 20 ? "…" : "");
  return t ? t[0].toUpperCase() + t.slice(1) : "";
}

export class PointTracker {
  private series: string | null = null;
  private seriesAt = 0;
  private lastNumber = 0;
  private done = new Set<string>();
  private open: { cue: Cue; at: number; words: string[]; said: string[]; ended: boolean; line: string; early?: boolean; group?: number[]; lastCueAt?: number; part?: ServicePart } | null = null;
  private last: { key: string; label: string; at: number; strong: boolean } | null = null;
  /** The point being heard starts a new set. */
  private restarting = false;
  /**
   * The last of the set was heard ("And lastly…"): another "lastly" isn't a
   * point after it. City of Christ (2026-11) said "And lastly" twice, six
   * minutes apart, and the second became one more point.
   */
  private ended = false;
  /** When giving was last talked about. */
  private givingAt = -Infinity;
  /**
   * A "first" heard again after a set of points, waiting for a "second" to
   * show it's a new set. "So the first thing you need to know…" twenty
   * minutes on was Grace Assembly's second talk (2026-11-13); "Number one,
   * James four verse seven" said again and again was one sermon's asides
   * (Habitat, 2026-11-15). Heard like any point, but kept until then.
   */
  private maybe: { point: HeardPoint | null; at: number; open: PointTracker["open"]; other?: string; soon?: boolean; heard?: NonNullable<PointTracker["open"]> } | null = null;
  /** The first point's own words, to know it said again (a recap) from a new list's first. */
  private firstSaid: string[] = [];
  /** The sermon's list, as announced before its first point ("five prophetic seasons"). */
  private announced: { noun: string; count: number; said: string; at: number } | null = null;
  /** The last question heard, for the point that answers it. */
  private asked: { text: string; at: number } | null = null;
  /** Every list the sermon has announced as its own, for knowing one announced again (a recap). */
  private lists = new Set<string>();
  /** The point being heard began while the service was in prayer. */
  private prayed = false;
  /** The service is in prayer now (heard's `praying`), and the sermon has closed (`closed`). */
  private praying = false;
  private closed = false;
  /** The part of the service the last line was heard in (service-part.ts). */
  private part: ServicePart = "sermon";
  /** The labels of the points of the set being heard, and the set before it (for taking a short set back as sub-points). */
  private setPoints: string[] = [];
  private prevSet: { series: string | null; lastNumber: number; done: Set<string>; last: PointTracker["last"]; at: number; points: string[] } | null = null;
  /** A side list announced (scriptures, prayer points, a point's own sub-points, a recap): its numbered items to pass over. */
  private aside: { left: number; until: number; begun?: boolean; kind: "sub" | "recap" | "other" } | null = null;
  /** Until when numbered items are the announcements (NOTICES_MS). */
  private noticesUntil = -Infinity;
  /** The end of the last line heard, for a signpost said over two lines. */
  private tail = "";

  constructor(
    private onPoint: (p: HeardPoint) => void,
    /** A point taken back by the preacher's correction, by its label. */
    private onTakeBack: (label: string) => void = () => {},
    /** A new set of points has begun: the ones before belong to the last speaker. */
    private onRestart: () => void = () => {},
    /** An item of a list passed over: a sub-point of the point being preached, a recap, or another list's (scriptures, prayer points). */
    private onSide: (kind: "sub" | "recap" | "other", number: number, text: string) => void = () => {},
    /**
     * A short set taken back: started inside a point ("Number one, is the delay…?
     * Number two…") and the sermon's count then went on ("Number four…"). Its
     * points (labels) were that point's sub-points.
     */
    private onResume: (labels: string[]) => void = () => {},
    /**
     * The point after its first whole sentence (EARLY_MIN_MS): the console
     * asks for its title now, and calls accept() if it's sure. Accepted, the
     * point is done here and isn't heard out; otherwise it's heard out and
     * goes to onPoint as before. accept() is false once that has happened.
     */
    private onEarly?: (p: HeardPoint, accept: () => boolean) => void,
  ) {}

  /** A numbered point is being heard now: what's said is its own words (unnumbered-point.ts). */
  get hearing(): boolean {
    return !!this.open;
  }

  /** A new service: nothing carried over. */
  reset() {
    this.series = null;
    this.noticesUntil = -Infinity;
    this.tail = "";
    this.lastNumber = 0;
    this.done.clear();
    this.open = null;
    this.last = null;
    this.restarting = false;
    this.maybe = null;
    this.ended = false;
    this.prayed = false;
    this.setPoints = [];
    this.prevSet = null;
    this.announced = null;
    this.aside = null;
    this.lists.clear();
    this.firstSaid = [];
  }

  /** A new set of points begins: the ones before belong to the last speaker. */
  private startOver() {
    this.prevSet = { series: this.series, lastNumber: this.lastNumber, done: new Set(this.done), last: this.last, at: this.last?.at ?? 0, points: this.setPoints };
    this.setPoints = [];
    // A list announced before the last point was the set's, not the next one's.
    if (this.announced && this.last && this.announced.at < this.last.at) this.announced = null;
    this.done.clear();
    this.series = null;
    this.lastNumber = 0;
    this.last = null;
    this.restarting = true;
    this.ended = false;
    this.onRestart();
  }

  /**
   * A finished sentence of the transcript. `praying`: the service is in prayer
   * now (lib/live/prayer.ts): numbered items then are prayer points ("Firstly,
   * church, we want to intercede…", Mensa Otabil; "Number one, you want to thank
   * the Almighty God…", E.A. Adeboye), not the sermon's.
   */
  heard(text: string, now: number, context: boolean | { praying?: boolean; story?: boolean; closed?: boolean; part?: ServicePart } = false) {
    const { praying = false, story = false, closed = false, part = "sermon" } = typeof context === "boolean" ? { praying: context } : context;
    this.part = part;
    if (this.series && now - this.seriesAt > SERIES_MS) this.series = null;
    if (GIVING.test(text)) this.givingAt = now;
    let cue = findCue(text, this.series, this.lastNumber);
    // The second a kept "first" waits for, said plainly ("And number two key, that will help your hunger for more": New
    // Heritage, 2026-12-31), though the set before it had got further.
    if (!cue && this.maybe && /\bnumber\s+two\b/i.test(text)) {
      const second = findCue(text, this.series, 1);
      if (second?.number === 2) cue = second;
    }
    // A signpost said over two lines ("…our conversation. The" / "second one is our relationship": The Habitat Church,
    // 2026-12-16, where point 2 went unheard and its recap later took point 3's place): read with the last line's end.
    const tail = this.tail;
    this.tail = text.slice(-TAIL_CHARS);
    if (!cue && tail) {
      const shift = tail.length + 1;
      const across = findCue(`${tail} ${text}`, this.series, this.lastNumber);
      if (across && across.start < shift && across.end > shift) cue = { ...across, start: 0, end: across.end - shift };
    }
    // After a list announced, its items in any word ("The second statement says…").
    if (!cue && this.announced && this.lastNumber < this.announced.count) {
      const m = ANY_ORDINAL.exec(text);
      if (m && ORDINALS[m[1].toLowerCase()] === this.lastNumber + 1) cue = { series: this.series ?? "point", number: this.lastNumber + 1, strong: false, start: m.index, end: m.index + m[0].length };
    }
    if (!cue && this.inList(now)) {
      const n = [
        ...[...text.matchAll(LISTED_NUMBER)].map((m) => ({ m, n: toNumber(m[1] ?? m[2]) })),
        ...[...text.matchAll(NUMBER_MISHEARD)].map((m) => ({ m, n: MISHEARD_NUMBERS[m[1].toLowerCase()] })),
      ].find((x) => x.n > this.lastNumber && x.n <= this.lastNumber + 2 && x.n <= this.announced!.count);
      if (n) cue = { series: this.series ?? "point", number: n.n, strong: true, start: n.m.index, end: n.m.index + n.m[0].length };
    }
    // In a story, only a clear "Number N" of the sermon's own count ("Level two was interpreting the dream" is the story's).
    if (cue && story && (!cue.strong || (!!this.series && cue.series !== this.series))) cue = null;
    // The main count going on after a short set started inside a point: that set was the point's sub-points.
    if (cue && cue.strong && !this.open && this.prevSet && this.setPoints.length <= 4 && cue.number === this.prevSet.lastNumber + 1 && cue.number !== this.lastNumber + 1 && now - this.prevSet.at < RESUME_MS) {
      const taken = this.setPoints;
      const p = this.prevSet;
      this.series = p.series;
      this.lastNumber = p.lastNumber;
      this.done = p.done;
      this.last = p.last;
      this.setPoints = p.points;
      this.prevSet = null;
      this.restarting = false;
      this.onResume(taken);
    }
    if (cue && !cue.strong && now - this.givingAt < GIVING_MS) cue = null;
    if (cue?.last && this.ended) cue = null;
    cue = this.notAPoint(text, cue, now);
    // In prayer, an item that prays is a prayer point: it's heard to the end of its words, then judged (tick).
    this.praying = praying || closed;
    this.closed = closed;
    // "Pillar number five." … "No, pillar number four.", after five already went.
    if (cue && !this.open && this.last && CORRECTING.test(text) && now - this.last.at < CORRECTION_MS && this.last.key !== `${cue.series}|${cue.number}`) {
      this.done.delete(this.last.key);
      this.onTakeBack(this.last.label);
      this.last = null;
    }
    if (this.maybe && now - this.maybe.at > (this.maybe.other || this.maybe.soon ? OTHER_FIRST_MS : RESTART_MS)) this.maybe = null;
    // The same point again under another word: "Number two… the second
    // reason why", "point number three… the third pillar" (Habitat,
    // 2026-11-08). Not a new series.
    // (Unless it's the "second" a kept "first" of that word waits for: "So the first lesson… The second lesson".)
    if (cue && this.series && cue.series !== this.series && cue.number !== 1 && cue.number <= this.lastNumber && !(cue.number === 2 && this.maybe?.other === cue.series)) cue = null;
    // A "first" of another word in the middle of a series: "take the first
    // step", three points in (The Hope Nation Church, 2026-11-29). It made
    // "Number four" Step 4. Kept, as a "first" said again is, until a
    // "second" of it shows it's a new set.
    const otherFirst = !!cue && cue.number === 1 && !!this.series && cue.series !== this.series && this.lastNumber >= 2 && !this.open && !this.maybe;
    if (otherFirst) {
      this.maybe = { point: null, at: now, open: null, other: cue!.series };
      this.maybe.open = this.opened(cue!, text, now);
      this.tickMaybe(now);
      return;
    }
    if (cue) {
      const key = `${cue.series}|${cue.number}`;
      // (Or straight after the set was closed: "And finally, obedience at all costs." then, a minute on,
      // "Number one, through the fear of God…": Bishop Oyedepo's second list, 2026-11, missed but for its fifth.)
      // (Or a clear "Number one" after a set whose first had another word: "How can you avoid hell? Number one…", eleven
      // minutes after "The second reason", was Reason 1 of the old set, and its number two went unheard: City of Christ, 2026-12-27.)
      const again = cue.number === 1 && (this.done.has(key) || (cue.strong && !!cue.unnamed && this.lastNumber >= 2)) && !this.open && this.last && (now - this.last.at > RESTART_MS || (this.ended && cue.strong));
      // The first said again after the rest, in its own words ("What do I call it? That is number four. Number one is
      // location action. Number two, who can remind me?", City of Christ, 2026-12-31): going back over them, until the next.
      if (cue.number === 1 && this.done.has(key) && !this.open && this.last && this.lastNumber >= 2 && this.inList(now) && this.saysFirst(text.slice(cue.end))) {
        this.aside = { left: this.lastNumber, until: now + 60_000, kind: "recap", begun: true };
        this.onSide("recap", 1, text);
        return;
      }
      // A clear "Number one" soon after three or more points, and not the first of them said again: the next list may be
      // starting ("What can prevent us from being grateful… Number one, comparison", two and a half minutes after point
      // seven, and its "Number two" five minutes on: Habitat, 2026-12-23, where the whole list was missed).
      if (!again && cue.number === 1 && cue.strong && this.done.has(key) && !this.open && !this.maybe && this.last && this.lastNumber >= 3 && !this.saysFirstAgain(text.slice(cue.end))) {
        this.maybe = { point: null, at: now, open: null, soon: true };
        this.maybe.open = this.opened(cue, text, now);
        this.tickMaybe(now);
        return;
      }
      // A "first" never said in the set before (it began at two: testimonies read out), minutes on: another set. Its
      // numbers were taken for done, and the sermon's own two and three went unheard (New Heritage, 2026-12-31).
      if (!again && cue.number === 1 && !this.done.has(key) && !this.open && this.last && this.lastNumber >= 2 && now - this.last.at > RESTART_MS) {
        if (cue.strong) this.startOver();
        else {
          this.done.clear();
          this.setPoints = [];
        }
        if (cue.unnamed) cue = { ...cue, series: "point" };
      }
      if (again && cue.strong && (this.lastNumber >= 2 || !this.last!.strong) && !this.maybe) {
        // "Number one" again, minutes after a set of points, or after a
        // "first thing you need to know" that was only the introduction
        // (Hope Nation, 2026-11-15: "Number one, strongholds"): a new set.
        this.startOver();
        // The last set's word ("Reason") isn't this one's.
        if (cue.unnamed) cue = { ...cue, series: "point" };
      } else if (again) {
        // A "first" again: wait for a "second" before believing it.
        this.maybe = { point: null, at: now, open: null };
        this.maybe.open = this.opened(cue, text, now);
        this.tickMaybe(now);
        return;
      } else if (this.maybe && (cue.number === 2 || (cue.number === 3 && cue.strong)) && !this.open && (!this.maybe.other || cue.series === this.maybe.other)) {
        // (Or a clear "Number three", the second said after its point: "Can you be trusted with access and greatness?
        // That's number two. … Number three, can you be trusted with fame…", Apostle Joshua Selman, 2026-12-13.)
        // The second of the new set: the first was a new set after all.
        const first = this.maybe;
        // Still being heard when the second came: what was said of it so far.
        // (Not if it was never a point: "Number one. Number one." said as a rank, a passage, a notice.)
        const heard = first.open ?? first.heard;
        const fp = heard && this.blocked(heard, false) ? null : (first.point ?? (first.open && this.point(first.open, false)));
        this.maybe = null;
        this.startOver();
        this.restarting = false;
        this.lastNumber = 1;
        if (fp) {
          this.series = fp.series;
          this.done.add(`${fp.series}|1`);
          this.last = { key: `${fp.series}|1`, label: fp.label, at: first.at, strong: fp.strong };
          this.setPoints.push(fp.label);
          this.firstSaid = fp.said.toLowerCase().match(/[a-z']{4,}/g) ?? [];
          this.onPoint({ ...fp, restart: true });
        }
        if (cue.series !== (this.series ?? cue.series) && !cue.strong) cue = { ...cue, series: this.series! };
      }
      if (this.maybe?.open && !this.done.has(key)) {
        // Before the "first" being kept finished, something else: let it go.
        this.maybe = null;
      }
    }
    if (this.maybe?.open) {
      this.maybe.open.words.push(...words(text));
      this.maybe.open.said.push(...words(text));
      this.maybe.open.ended = SENTENCE_END.test(text);
      this.tickMaybe(now);
      if (!cue) return;
    }
    if (cue) {
      const key = `${cue.series}|${cue.number}`;
      const o = this.open;
      const next = o ? Math.max(o.cue.number, ...(o.group ?? [])) + 1 : 0;
      if (o && o.cue.series === cue.series && o.cue.number === cue.number) {
        // Said again straight away ("Pillar number one… Pillar number one, the world's pattern").
        this.add(text);
      } else if (o && cue.series === o.cue.series && cue.number === next && !CORRECTING.test(text) && !this.done.has(key) && (o.group?.length ?? 0) < GROUP_MAX - 1 && now - (o.lastCueAt ?? o.at) <= POINT_WINDOW_MS) {
        // The next one named while this one is still heard: said together, they go up together.
        o.group = [...(o.group ?? []), cue.number];
        o.lastCueAt = now;
        this.lastNumber = cue.number;
        this.ended = !!cue.last;
        this.add(text);
      } else if (!this.done.has(key)) {
        // A new point, or a correction of the one being heard ("five. No, pillar number four").
        this.series = cue.series;
        this.seriesAt = now;
        this.lastNumber = cue.number;
        this.ended = !!cue.last;
        this.open = this.opened(cue, text, now);
        this.prayed = this.praying;
      } else if (this.open) {
        this.add(text);
      }
    } else if (this.open) {
      this.add(text);
    }
    this.tick(now);
  }

  /**
   * The signpost, unless the line shows it isn't one of the sermon's points:
   * a question, a recap, a prayer point, service business, a statement in a
   * story, or an item of a side list announced before it. Keeps track of the
   * lists announced.
   */
  private notAPoint(text: string, cue: Cue | null, now: number): Cue | null {
    const a = ANNOUNCED.exec(text);
    // Teaching given before, mentioned ("I have taught you that there are three levels of authority",
    // "I've shared with you now that there are five…"): not a list beginning.
    const before = a ? text.slice(0, a.index) : "";
    const told = /\b(?:taught|told|said|shared|mentioned|preached|learn(?:ed|t)|showed|explained)\b/i.test(before);
    if (a && !NOT_A_LIST.test(a[2])) {
      const count = toNumber(a[1]);
      const noun = singular(a[2]);
      if (this.lists.has(noun)) {
        // The sermon's list announced again: "I've shared with you now that there are five prophetic seasons. Number one is…"
        this.aside = { left: count, until: now + SIDE_LIST_MS, kind: "recap" };
      } else if (told) {
        // Something taught elsewhere, not a list starting.
      } else if (SIDE_LIST.test(noun) || PRAYER_POINT.test(text) || (this.lastNumber > 0 && (PLAIN_LIST.test(noun) || now - (this.last?.at ?? 0) < INSIDE_POINT_MS))) {
        // Scriptures, prayer points, or a list inside a point ("there are three things that happen").
        this.aside = { left: count, until: now + SIDE_LIST_MS, kind: SIDE_LIST.test(noun) || PRAYER_POINT.test(text) ? "other" : "sub" };
      } else {
        // The sermon's list (before its first point, or its next list a while after the last:
        // "And there are three major keys", Mensa Otabil): after points, a new set starts here.
        if (this.lastNumber > 0) this.startOver();
        this.announced = { noun, count, said: text.slice(a.index).trim().slice(0, 200), at: now };
        this.lists.add(noun);
      }
    } else if (SORTED.test(text) && this.lastNumber > 0) {
      this.aside = { left: 3, until: now + SORTED_MS, kind: "sub", begun: true };
    } else if (NEGATIVE_LIST.test(text)) {
      this.aside = { left: 6, until: now + 60_000, kind: "sub" };
    }
    if (/\?\s*["'”’)]*\s*$/.test(text)) this.asked = { text: text.trim().slice(-200), at: now };
    if (!cue) return null;
    // The sentence with the signpost in it ("…is active. Alright?" isn't a question about the point).
    const from = Math.max(text.lastIndexOf(". ", cue.start), text.lastIndexOf("! ", cue.start), text.lastIndexOf("? ", cue.start)) + 1;
    const rest = text.slice(cue.start);
    const stop = rest.search(/[.!?](?:\s|$)/);
    const sentence = text.slice(from, stop < 0 ? text.length : cue.start + stop + 1).trim();
    // Asked before the number ("What is the first thing…", "Are you ready for number two?"), not a point
    // put as a question ("Number two, why must we stand in the gap?").
    const asked = /\w/.test(text.slice(from, cue.start)) && QUESTION.test(sentence) && !FILL_IN.test(sentence);
    if (RECAP.test(sentence) && !asked) {
      this.onSide("recap", cue.number, text);
      return null;
    }
    if (PRAYER_ITEM.test(sentence)) {
      this.onSide("other", cue.number, text);
      return null;
    }
    if (asked || (READING_LESSON.test(sentence) && IS_READING.test(sentence)) || PRAYER_POINT.test(text) || SERVICE.test(sentence) || DATE.test(sentence) || (STATEMENT.test(sentence) && !STATEMENT_POINT.test(sentence))) return null;
    // The sermon's own word ("Second key to understanding the parable…", three keys announced) isn't a side list's item.
    const ownWord = !!this.announced && singular(this.announced.noun) === singular(cue.series);
    // A list announced starts at its first: "There are two lessons there", then "Number two, unmet expectations", is the
    // sermon's own second (Habitat, 2026-12-23), as the one its kept "first" waits for or the count's next.
    const mainNext = !!this.aside && !this.aside.begun && cue.strong && cue.number > 1 && (this.maybe ? cue.number === 2 : cue.number === this.lastNumber + 1);
    // (Or the sermon's next, after going back over the ones before: "Number three, what it is? Okay. Number four now.")
    const pastRecap = this.aside?.kind === "recap" && !!this.aside.begun && cue.strong && cue.number === this.lastNumber + 1;
    if (mainNext || pastRecap) this.aside = null;
    if (this.aside && !ownWord && now < this.aside.until && this.aside.left > 0) {
      // Only a numbered item counts down the side list; the sermon's next point after it still comes.
      if (cue.strong || cue.number <= this.aside.left) {
        this.aside.left--;
        this.aside.begun = true;
        this.onSide(this.aside.kind, cue.number, text);
        return null;
      }
    }
    if (this.aside && (now >= this.aside.until || this.aside.left <= 0)) this.aside = null;
    return cue;
  }

  /** A list the sermon announced is being gone through. */
  private inList(now: number): boolean {
    return !!this.announced && now - this.announced.at < SERIES_MS && this.lastNumber < this.announced.count;
  }

  /** The point is one of the list the sermon announced. */
  private inListOf(o: NonNullable<PointTracker["open"]>): boolean {
    return !!this.announced && o.at >= this.announced.at && o.at - this.announced.at < SERIES_MS && o.cue.number <= this.announced.count;
  }

  /** These words are the first point's, as far as they go ("location action" for "locational shift"). */
  private saysFirst(said: string): boolean {
    const w = (said.split(/[.?!]/)[0].toLowerCase().match(/[a-z']{5,}/g) ?? []).map((x) => x.slice(0, 6));
    return w.some((x) => this.firstSaid.some((f) => f.startsWith(x)));
  }

  /** Whether these words are the first point's again: half of them or more, or too few to tell. */
  private saysFirstAgain(said: string): boolean {
    const w = said.toLowerCase().match(/[a-z']{4,}/g) ?? [];
    return w.length === 0 || w.filter((x) => this.firstSaid.includes(x)).length >= w.length / 2;
  }

  /** A point starting at its signpost. */
  private opened(cue: Cue, text: string, now: number) {
    // From the signpost on: what came before it in the sentence ("…to the
    // Lord. Alright? Now the second point is…") belongs to the last point.
    const before = text.slice(0, cue.start);
    const from = text.slice(Math.max(before.lastIndexOf(". "), before.lastIndexOf("? "), before.lastIndexOf("! ")) + 1).replace(/^[.!?:;\s]+/, "");
    return { cue, at: now, words: words(from), said: words(text.slice(cue.end)), ended: SENTENCE_END.test(text), line: from, part: this.part };
  }

  /** The kept "first", once heard in full. */
  private tickMaybe(now: number) {
    const o = this.maybe?.open;
    if (!this.maybe || !o) return;
    const waited = now - o.at;
    if (waited < POINT_WINDOW_MS && o.words.length < ENOUGH_WORDS) return;
    if (!o.ended && waited < POINT_MAX_MS && o.words.length < ENOUGH_WORDS) return;
    this.maybe.open = null;
    this.maybe.heard = o;
    this.maybe.point = this.point(o, false);
  }

  private point(o: NonNullable<PointTracker["open"]>, restart: boolean): HeardPoint {
    const l = label(o.cue.series, o.cue.number);
    const overview = !!o.group?.length || (o.cue.number === 1 && NEXT_NAMED.test(o.said.slice(0, OVERVIEW_WORDS).join(" ")));
    const question = this.asked && o.at - this.asked.at <= QUESTION_BEFORE_MS && o.at >= this.asked.at ? this.asked.text : undefined;
    return {
      label: l, series: o.cue.series, number: o.cue.number, text: o.words.join(" ").trim(), said: o.said.join(" ").trim(), strong: o.cue.strong, restart,
      ...(overview && { overview }), ...(o.group?.length && { count: 1 + o.group.length }), ...(this.announced && { announced: this.announced.said }), ...(question && { question }), at: o.at,
    };
  }

  /** More of the point being heard. */
  private add(text: string) {
    if (!this.open) return;
    this.open.words.push(...words(text));
    this.open.said.push(...words(text));
    this.open.ended = SENTENCE_END.test(text);
    this.open.line = text;
  }

  /** Call every second or so: a point goes for its title once enough has been said. */
  tick(now: number) {
    this.tickMaybe(now);
    const o = this.open;
    if (!o) return;
    const waited = now - (o.lastCueAt ?? o.at);
    // Its first whole sentence: the title is tried now (onEarly).
    if (this.onEarly && !o.early && !o.group && o.ended && waited >= EARLY_MIN_MS && o.said.filter((w) => /[a-z0-9]/i.test(w)).length >= EARLY_WORDS && !QUESTION.test(o.line) && !this.blocked(o, this.prayed)) {
      o.early = true;
      this.onEarly(this.point(o, this.restarting), () => {
        // Heard out already, or another point joined it meanwhile: it goes with them.
        if (this.open !== o || o.group) return false;
        this.finish(o, Date.now(), false);
        return true;
      });
    }
    if (waited < POINT_WINDOW_MS && o.words.length < ENOUGH_WORDS) return;
    // Still mid-sentence: the point isn't finished yet.
    if (!o.ended && waited < POINT_MAX_MS && o.words.length < ENOUGH_WORDS) return;
    this.finish(o, now, true);
  }

  /** Counting, a prayer point said in prayer, or an item that isn't the sermon's (NOT_A_POINT): not a sermon point. */
  private blocked(o: NonNullable<PointTracker["open"]>, prayed: boolean): "counting" | "prayer" | "notice" | "other" | null {
    const said = o.said.join(" ").toLowerCase().match(/[a-z0-9]+/g) ?? [];
    if (said.length >= 2 && said.filter((w) => COUNTING.test(w)).length / said.length >= 0.6) return "counting";
    // Nothing but the numbers, all told: "What is the number one? Number one. Number one."
    if ((o.words.join(" ").toLowerCase().match(/[a-z0-9]+/g) ?? []).every((w) => COUNTING.test(w))) return "counting";
    // "Say it again three times. Number one. That's number two." (City of Christ, 2026-12-20): counting the times said.
    // (Not "The last one, that is number twelve": New Heritage, 2026-12-31.)
    if (!o.cue.last && /^\W*(?:that'?s|that\s+is)\s+number\s+\w+\b/i.test(o.said.join(" "))) return "counting";
    if (o.at < this.noticesUntil) return "notice";
    // Said in a testimony, the offering, the altar call or the announcements: not the sermon's.
    if (o.part === "notices") return "notice";
    if (o.part && o.part !== "sermon") return "other";
    // ("The first thing they said, you shall be called was what?" is a blank to fill, not a story.)
    if (!o.cue.strong && IN_A_STORY.test(o.said.join(" ")) && !FILL_IN.test(o.said.join(" ").match(/^[^.!?]*[.!?]/)?.[0] ?? "")) return "other";
    const words = o.said.join(" ").slice(0, 250);
    for (const [re, kind] of NOT_A_POINT) if (re.test(words)) return kind === "notice" ? "notice" : "other";
    // Said in prayer, and praying ("Father…", "we want to intercede", "you want to thank…"): a prayer point.
    // (Not one of the list the sermon announced, before its close: crossover preachers pray after every point, "Number
    // seven. You are going to say, Lord, I want to travel with godly prudence": New Heritage, 2026-12-31.)
    if (prayed && !(this.inListOf(o) && !this.closed) && (PRAYING_WORDS.test(o.words.join(" ")) || (this.closed && PRAYING_AFTER_CLOSE.test(o.words.join(" "))))) return "prayer";
    return null;
  }

  /** The point heard: counted, and (`emit`) sent for its title. Not emitted when its early title was taken. */
  private finish(o: NonNullable<PointTracker["open"]>, now: number, emit: boolean) {
    this.open = null;
    const prayed = this.prayed;
    this.prayed = false;
    const blocked = this.blocked(o, prayed);
    if (blocked === "counting") return;
    if (blocked === "notice") {
      // The announcements' numbers aren't the sermon's: its "Number one", "Secondly"… count afresh.
      this.noticesUntil = o.at + NOTICES_MS;
      this.lastNumber = 0;
      this.done.clear();
      this.last = null;
    }
    if (blocked) {
      this.onSide("other", o.cue.number, o.words.join(" "));
      return;
    }
    const key = `${o.cue.series}|${o.cue.number}`;
    this.done.add(key);
    for (const n of o.group ?? []) this.done.add(`${o.cue.series}|${n}`);
    this.last = { key, label: label(o.cue.series, o.cue.number), at: now, strong: o.cue.strong };
    if (o.cue.number === 1) this.firstSaid = o.said.join(" ").toLowerCase().match(/[a-z']{4,}/g) ?? [];
    const restart = this.restarting;
    this.restarting = false;
    const heardPoint = this.point(o, restart);
    this.setPoints.push(heardPoint.label, ...(o.group ?? []).map((n) => label(o.cue.series, n)));
    if (o.group?.length) this.last = { key: `${o.cue.series}|${o.group.at(-1)}`, label: label(o.cue.series, o.group.at(-1)!), at: now, strong: o.cue.strong };
    if (emit) this.onPoint(heardPoint);
  }
}

/** Words too small to matter when checking a title against what was heard. */
const SMALL_WORDS = new Set(["a", "an", "the", "and", "or", "of", "to", "in", "on", "is", "are", "be", "it", "we", "you", "your", "our", "his", "my", "for", "with", "that", "this", "as", "at", "by"]);
const wordsOf = (s: string) => s.toLowerCase().replace(/[’']/g, "'").match(/[a-z0-9']+/g) ?? [];

/** Every word of the title was heard (allowing plurals and endings): nothing put in by the AI. */
export function asHeard(title: string, heard: string): boolean {
  // A word and the same word without an ending: "places" and "place", "fortified" and "fortify".
  const forms = (w: string) => [w, ...["'s", "s", "es", "ed", "d", "ing"].filter((e) => w.endsWith(e) && w.length > e.length + 2).map((e) => w.slice(0, -e.length))];
  const said = new Set(wordsOf(heard).flatMap(forms));
  return wordsOf(title).every((w) => SMALL_WORDS.has(w) || forms(w).some((f) => said.has(f)));
}

/**
 * A title without the words that only lead into a point: "The first thing
 * you need to know is that the mind is…" is "The mind is…" (Hope Nation,
 * 2026-11-15). Applied to every title, whatever the AI wrote.
 */
export function withoutLeadIn(title: string): string {
  const signpost = /^(?:so\s+|and\s+|now\s+)?(?:the\s+|my\s+)?(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|next|last|final|other)\s+(?:thing|point|one|key|truth|lesson)\b\s*/i;
  const know = /^(?:that\s+)?(?:you|we)\s+(?:need|have|want|ought|must)\s+to\s+(?:know|understand|see|note|remember|realise|realize)\b\s*/i;
  let t = title.replace(signpost, "");
  const led = t !== title;
  const t2 = t.replace(know, "");
  // "is that…", "that…", only after a lead-in: "That day changed everything" keeps its "That".
  t = led || t2 !== t ? t2.replace(/^[\s,:;-]*(?:is|are|was|says?)?\b[\s,:;-]*/i, "").replace(/^that\b[\s,:;-]*/i, "") : t;
  t = t.replace(/^[\s,:;-]+/, "");
  // Nothing left (the whole title was a lead-in): keep it as written.
  return t ? t[0].toUpperCase() + t.slice(1) : title;
}

/**
 * The title said word for word straight after a signpost of the form "the
 * first one is…", "the second thing we have to do is to…": the point stated
 * plainly. "So the first one is the fleeting days" and "the second one is the
 * essence of life" waited as cards at The Habitat Church (2026-12-09), the
 * AI not sure; a title from anywhere else ("Take the first step", "In the
 * twelve months") still waits.
 */
export function saidAfterIs(title: string, heard: string): boolean {
  const norm = (x: string) => x.toLowerCase().replace(/[’`]/g, "'").replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();
  const t = norm(title);
  if (!t) return false;
  const escaped = t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`\\b(?:first|second|third|fourth|fifth|sixth|seventh|last|final|next) (?:one|thing|point|lesson|key|step|truth|principle|way)(?: [a-z']+){0,6}? is (?:that |to )?${escaped}\\b`);
  return re.test(norm(heard));
}

/** Words that only carry a phrase on: a title that stops just before one left the rest of the point out. */
const CARRIES_ON = new Set(["like", "such", "of", "that", "which", "who", "whom", "whose", "unless", "until", "without", "except", "than"]);

/**
 * The title stops where the preacher's sentence didn't: "You don't pray in
 * tongues to deal with things" from "…to deal with things like to rebuke the
 * enemy" (2026-12) says something he never said. Only when he ran straight
 * on, with no pause, every time he said those words.
 */
export function cutShort(title: string, heard: string): boolean {
  const end = wordsOf(title).slice(-3);
  if (!end.length) return false;
  const tokens = [...heard.toLowerCase().replace(/[’`]/g, "'").matchAll(/[a-z0-9']+|[.,;:?!]/g)].map((m) => m[0]);
  let found = false;
  for (let i = 0; i + end.length <= tokens.length; i++) {
    if (!end.every((w, j) => tokens[i + j] === w)) continue;
    if (!CARRIES_ON.has(tokens[i + end.length] ?? "")) return false;
    found = true;
  }
  return found;
}

/**
 * The people are being called to pray, in the words heard or just before
 * them: a numbered item there is a prayer point, not the sermon's ("when we
 * go to the second aspect of our prayer… the first assurance is of the
 * presence of God. I like you to pray", 2026-12-31). Over 218 points from six
 * weeks of services, none that rightly went up by itself had this near it.
 */
const CALLED_TO_PRAY = /\b(?:somebody|everybody|you to|let us|let's|begin to|going to|want to|you will|now|like to) pray\b|\bpray now\b|\bprayer points?\b|\bof our prayer\b/;
const JUST_BEFORE_CHARS = 400;
export function calledToPray(heard: string, before = ""): boolean {
  return CALLED_TO_PRAY.test(`${before.slice(-JUST_BEFORE_CHARS)} ${heard}`.toLowerCase().replace(/[’`]/g, "'"));
}
