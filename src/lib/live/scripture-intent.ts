// What the preacher means by a passage they name: to have it up now, or to
// talk about it. "Turn with me to John 3:16", a verse read out, and "as we
// saw earlier in Genesis 12" are for the screen; "I remember reading
// something similar in Romans 8" and "the Bible says in Proverbs 3:5 that we
// should trust in the Lord" are the preacher's own words about a passage,
// and are left as cards for the operator.
//
// Read from what's known when Auto decides: the line before, and the words
// either side of the reference in this line. Whether a passage is being read
// is told by its words, not by the phrasing: "the Bible says that casting
// down imaginations…" is the verse itself (2 Corinthians 10:5), "says that
// we should trust in the Lord" is a summary of one. A reference said on its
// own ("Proverbs 4:23.") can't be told yet: it goes up, as before. Auto
// never waits to find out: projection is as fast as it was (0.03 ms a check).
//
// Hand-labelled on 385 references of 15 sermons (2026-11-30): of the 368
// real ones, 329 were for the screen and 39 talked about (37) or compared
// (2).

import { contentWords } from "@/lib/scripture/word-overlap";

export type ScriptureIntent = "turn" | "read" | "back" | "discuss" | "compare" | "unclear";

/** For the screen now, or a card. */
export const intentShows = (i: ScriptureIntent) => i !== "discuss" && i !== "compare";

/** Pointing back to a passage already read: it goes up again ("as we saw earlier in Genesis 12"). */
const BACK = /\b(?:we (?:read|saw|looked at|started|said)|as (?:we|i) (?:said|saw|read)|remember|earlier|where we (?:started|read)|(?:go|going|get|come|coming) back to|previous(?:ly)?|last (?:week|service|sunday))\b/i;
/** Asking the church to go there, or to see it. */
const TURN = /\b(?:turn|open|look(?:ing)? at|let'?s (?:read|look|see|go)|go(?:ing)? to|read(?:ing)?|show (?:them|me|us)|on the screen|our (?:text|scripture)|taken from|consider|watch|jump to|start (?:from|at)|from verse|together|please|i (?:want|will|'ll|'m going) (?:to )?(?:quote|read)(?: it)?(?: to you)?)\b/i;
/**
 * Likening it to another passage. Not "let me take you to another scripture", which goes there, nor words read
 * from a verse ("thou hast also found grace in my sight. Verse thirteen"): both were held, New Heritage, 2026-12-31.
 */
const COMPARE = /\b(?:similar|similarly|likewise|compare[ds]?|comparing|parallel|same thing|(?:like|as) (?:it'?s |is )?(?:described|said|written|recorded)|also (?:is )?(?:in|found in)|(?<!\b(?:to|at|read|see|open|consider|give (?:me|us)|show (?:me|us)) )another (?:place|scripture|passage))\b/i;
/** Not going to read it: "I'm not about to ask you what John 3:16 says", "if you read James 3…". */
const NOT_NOW = /\b(?:not (?:about|going) to|won'?t|will not|don'?t (?:have time|want) to|no time to|if you read)\b/i;
/** The preacher's own story about a passage: what it did for them, not reading it. */
const STORY = /\b(?:struck me|i saw|when i (?:saw|read)|the lord (?:told|showed|gave) me|came to my (?:heart|mind|spirit)|that'?s (?:paul|jesus|peter|david|moses) (?:speaking|talking)|i knew (?:that )?scripture)\b/i;
/** Words after the reference that report what it says rather than say it. */
const ABOUT = /^\s*(?:,\s*)?(?:(?:it |he |she |paul |jesus |the bible )?(?:says?|said|tells us|talks about|teaches|shows us)\s+(?:that|about|us that|how)\b|talks about|is (?:our|the|a|about|where|what)\b|and you (?:see|will see)|here\b|you see\b|(?:is|was) (?:talking|speaking) about\b|(?:is|was) describing\b|describes\b|(?:is|was) saying\b|(?:is|was) a promise\b|,?\s*we see that\b)/i;
/** Going back over passages already explained: "we explained that from…", "we've seen from Romans 3 that…" (Peter Alabi, 2026-11). */
const RECAP = /\bwe(?:'ve| have)? (?:explained|seen|established)(?: that)? (?:from|in)\b/i;


/** The share of the words said (that could pick out a verse) found in the passage's text, in any wording given. */
function quoted(said: string, verses: string[]): number {
  const words = [...new Set(contentWords(said))];
  if (words.length < 3) return 0;
  let best = 0;
  for (const v of verses) {
    const has = new Set(contentWords(v));
    best = Math.max(best, words.filter((w) => has.has(w)).length / words.length);
  }
  return best;
}

/** Of the passage's own words that could pick it out, the share said. */
function covered(said: string, verses: string[]): number {
  const has = new Set(contentWords(said));
  let best = 0;
  for (const v of verses) {
    const words = [...new Set(contentWords(v))];
    if (words.length) best = Math.max(best, words.filter((w) => has.has(w)).length / words.length);
  }
  return best;
}

/** Said as much as this of the verse's words, it's being read. */
const READ_SHARE = 0.5;
/** Saying this little of the verse's words, after "says that…", it's being talked about. */
const SUMMARY_SHARE = 0.34;
/** Words before the reference, in this line, that it's read by. */
const NEAR_WORDS = 8;

/**
 * The intent of a passage named in `line` (from `start` to `end`), given the
 * line before and the passage's text in the translations loaded.
 */
/**
 * A passage left unclear when it was named, once the next line is heard:
 * read (its words, or "it says…") or talked about.
 */
export function readNext(next: string, verses: string[]): boolean {
  if (quoted(next, verses) >= READ_SHARE || covered(next, verses) >= SUMMARY_SHARE) return true;
  return /^\s*(?:(?:and\s+)?(?:it|he|the bible|the scripture|the word)\s+(?:says?|said|tells us|reads)\b|let'?s read|read (?:it|with me|together)|one,? two|together)/i.test(next) && contentWords(next).length <= 12;
}

export function scriptureIntent(input: { before: string; line: string; start: number; end: number; verses: string[] }): ScriptureIntent {
  const { before, line, start, end, verses } = input;
  const lead = line.slice(0, start);
  const near = lead.split(/\s+/).slice(-NEAR_WORDS).join(" ");
  const after = line.slice(end);
  // Read: the verse's words after it, or just before it (named once quoted: "…is death. Romans 8:6").
  if (quoted(after, verses) >= READ_SHARE || covered(after, verses) >= READ_SHARE) return "read";
  if (quoted(`${before} ${lead}`, verses) >= READ_SHARE && covered(`${before} ${lead}`, verses) >= SUMMARY_SHARE) return "read";
  if (NOT_NOW.test(near)) return "discuss";
  // Next in the reading, not now: "and then we will read verse seventy" while verse 68 is read
  // (New Heritage, 2026-12-09): Luke 1:70 went up over it. It waits as a card.
  if (/\b(?:(?:and )?then|after (?:that|this)|later(?: on)?|next)\s*,?\s+(?:we|i)(?:'ll| will| shall| are going to| am going to|'re going to|'m going to) (?:also )?read\b/i.test(near)) return "discuss";
  // Pointed to for reading later, anywhere before it in the line: "If you read James chapter 3 verse 2 and you read down to verse 10…".
  if (/\b(?:if you (?:are )?read(?:ing)?\b(?!\s+(?:with|along))|you can read it\b|ask you to read\b|if you doubt,? read\b)/i.test(lead)) return "discuss";
  if (RECAP.test(near)) return "discuss";
  // A list of passages, none of it read: "Luke 22:32, Acts 4:31." "That's why you have Ephesians 3:16, Colossians 1:11, Ephesians 1:7 and more."
  if (new Set(line.match(/\b\d{1,3}\s*:\s*\d{1,3}\b/g)?.map((r) => r.replace(/\s/g, "")) ?? []).size >= 2 && quoted(after, verses) < SUMMARY_SHARE && covered(after, verses) < SUMMARY_SHARE && !TURN.test(lead)) return "discuss";
  // Pointed to for later, not read now: "you can read it from verse 1 to 25", "I'm going to omit reading Ephesians 3:16".
  if (/\b(?:you can (?:read|check) it|omit(?:ting)? reading|(?:read|check) it (?:yourself|later)|bookmark)\b/i.test(`${near} ${after}`)) return "discuss";
  // ("Remember also in John 1, John 1:10, John writing said…": going back to it, not likening it.)
  if (/^\W*(?:and |so |now )?remember\b/i.test(lead)) return "back";
  if (COMPARE.test(near)) return "compare";
  if (BACK.test(near)) return "back";
  if (TURN.test(near)) return "turn";
  if (STORY.test(`${before} ${lead}`)) return "discuss";
  // Reporting what it says, in words that aren't the verse's.
  if (contentWords(after).length >= 3 && ABOUT.test(after) && quoted(after, verses) < SUMMARY_SHARE) return "discuss";
  // "The Bible says in Isaiah 40:31 that we need his strength": what it says, in other words.
  if (/\b(?:says?|said|tells us|shows us)\s+(?:in|from)\s+(?:the\s+)?(?:book\s+of\s+)?$/i.test(lead.split(/\s+/).slice(-NEAR_WORDS).join(" ") + " ") && /^\s*,?\s*that\b/i.test(after) && quoted(after, verses) < SUMMARY_SHARE) return "discuss";
  // Asked about rather than read: "what does John 3:16 say?"
  if (/\bwhat (?:does|did|is)\s*$/i.test(near) && /^\s*(?:say|said|mean|talking)\b/i.test(after)) return "discuss";
  return "unclear";
}
