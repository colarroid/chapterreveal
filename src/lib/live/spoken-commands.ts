// What a preacher says to the media desk: "next verse", "Next, next.",
// "let's go to the next one", "go back one", or just the verse number,
// "Twenty six.", while a passage is being read.
//
// "Next verse" and "previous verse" are acted on as soon as they're heard.
// The shorter ones are only taken from a finished sentence that is nothing
// else: "next" turns up all through a sermon ("next week", "your next
// environment", "what you wear next"), and a number on its own could be an
// answer to a question. A real service (Hope Nation, 2026-11-08) said all of
// these, and only "next verse" moved the screen.

import { tokenize } from "@/lib/scripture/tokenize";

/**
 * Move one verse on or back, or to a verse of the passage being read.
 * `how` a number was said, when it isn't a sentence of its own:
 * - "next": in passing ("…as early as thee, fifty five."): only the verse after the one up;
 * - "ask": asked for ("Go to twenty now", "Now, show me nine"): any verse of the chapter up;
 * - "says": read out ("Twenty one says, going on from there"): a verse a little further on.
 */
export type VoiceCommand = "next" | "prev" | { verse: number; how?: "next" | "ask" | "says" };

/**
 * "Verse" as the transcriber hears it after "next" or "previous": "the next
 * fast" (The Habitat Church, 2026-11-25, four times, so the screen stayed
 * where it was), "next bus". Never anything else in any service so far.
 */
const VERSE_WORD = String.raw`(?:verse|fast|bus|vast|vest)`;
const COMMAND_RE = new RegExp(String.raw`\b(next|previous|prev)\s+${VERSE_WORD}\b`, "gi");

/** "Next verse", "previous verse": from the words as they're heard. */
export function commandsIn(text: string): VoiceCommand[] {
  return [...text.matchAll(COMMAND_RE)].map((m) => (m[1].toLowerCase() === "next" ? "next" : "prev"));
}

/** Words that may come before a cue without changing it: "Okay, next." */
const LEAD = String.raw`(?:(?:ok(?:ay)?|now|yes|yeah|alright|all right|so|and|media|please|thank you)[\s,]+)*`;
const NEXT = new RegExp(String.raw`^${LEAD}(?:(?:let'?s|we)\s+)?(?:(?:go|move)\s+(?:on\s+)?to\s+)?(?:the\s+)?next(?:\s+one)?(?:\s+please)?(?:[\s,]+next(?:\s+one)?)*(?:\s+please)?$`, "i");
// "Back.", "Go back.", "Go back, please." Not "let's go back", nor "so let's go back" (back to the scripture).
const BACK = new RegExp(String.raw`^(?:(?:ok(?:ay)?|now|yes|yeah|alright|all right|media|please)[\s,]+)*(?:go\s+)?back(?:[\s,]+please)?$`, "i");
const PREV = new RegExp(String.raw`^${LEAD}(?:(?:let'?s|we)\s+)?(?:go\s+back\s+one|back\s+one|(?:go\s+to\s+)?the\s+(?:one\s+before|previous\s+one)|previous(?:\s+one)?)(?:\s+please)?$`, "i");

/** A finished line's sentences, each without its end punctuation. */
const sentences = (text: string) =>
  text
    .split(/[.!?;]+/)
    .map((s) => s.trim().replace(/[,:]+$/, "").trim())
    .filter(Boolean);

/** A sentence that is a verse number and nothing more: "Twenty six", "Verse thirty four", "26". */
function verseNumber(sentence: string): number | null {
  const tokens = tokenize(sentence).filter((t) => !t.punct);
  const words = tokens.filter((t) => t.text !== "verse");
  if (tokens.length - words.length > 1 || words.length !== 1 || words[0].num === undefined) return null;
  const n = words[0].num;
  return n >= 1 && n <= 176 ? n : null;
}

const ASK = new RegExp(String.raw`^${LEAD}(?:let'?s\s+|can\s+(?:you|we)\s+|(?:i\s+want\s+you\s+to\s+)?)?(?:go|move|jump|take\s+(?:me|us)|show\s+(?:me|us))\s+(?:(?:on|back|over)\s+)?(?:to\s+)?(.+?)(?:\s+(?:now|please))*$`, "i");
const SAYS = new RegExp(String.raw`^${LEAD}([a-z]+(?:[\s-][a-z]+){0,3}|\d+)\s+says\b`, "i");
/** A number after one of these belongs to it: "chapter three, twenty two". */
const NUMBER_FOR = /(?:\d|chapters?|psalms?|verses?)$/i;

/** A verse number said in part of a sentence, and how (VoiceCommand). */
function numberSaid(sentence: string): Exclude<VoiceCommand, string> | null {
  const asked = ASK.exec(sentence);
  const n = asked && verseNumber(asked[1]);
  if (n) return { verse: n, how: "ask" };
  const says = SAYS.exec(sentence);
  const s = says && verseNumber(says[1]);
  if (s) return { verse: s, how: "says" };
  // "The seventeen."
  const the = /^(?:and\s+|now\s+|then\s+)?(?:the|and|then|now)\s+(\S+(?:\s+\S+)?)$/i.exec(sentence);
  const t = the && verseNumber(the[1]);
  if (t) return { verse: t, how: "next" };
  const comma = sentence.lastIndexOf(",");
  if (comma < 0) return null;
  const before = tokenize(sentence.slice(0, comma)).filter((x) => !x.punct).at(-1);
  const c = verseNumber(sentence.slice(comma + 1));
  return c && before && before.num === undefined && !NUMBER_FOR.test(before.text) ? { verse: c, how: "next" } : null;
}

/** How long after the verse up went up, or was last read or named, a number means the one after it. */
export const NUMBER_NEXT_MS = 3 * 60_000;
/** Up to here a number is as often a count ("two…", "three. I think it's three"): only while the passage is being read. */
const COUNTS_TO = 10;
/** "Twenty one says…" with verse 18 up: this far on at most. */
const SAYS_REACH = 10;

/**
 * The verse a number means with one verse up (`up`, the last of its range), or
 * null. In every service to 2026-12-27, a number on its own that was the one
 * after the verse up meant that verse (Luke 18:25, 26, 27; 1 Corinthians 3:13,
 * 14; Matthew 16:16, 17), but for small numbers used to count. Only a verse of
 * a range being read moved: at Sons of God is Zion the operator put seventeen
 * up by hand as the preacher called them.
 */
export function verseMeant(cue: Exclude<VoiceCommand, string>, up: { verse: number; last: number; verses: number }, state: { quietMs: number; read: boolean }): number | null {
  const n = cue.verse;
  if (n > up.verses || (n >= up.verse && n <= up.last)) return null;
  // ("Okay, let's jump to three", Matthew 2 being read: City of Christ, 2026-12-20.)
  if (cue.how === "ask" && (n > 3 || (n === up.last + 1 && state.read))) return n;
  if (state.quietMs > NUMBER_NEXT_MS) return null;
  if (cue.how === "says" && n > COUNTS_TO && n > up.last && n <= up.last + SAYS_REACH) return n;
  if (n !== up.last + 1) return null;
  return n > COUNTS_TO || (n > 3 && state.read) ? n : null;
}

/**
 * The short cues in a finished line: "Next.", "Next, next." (once), "Let's
 * go to the next one.", "Go back one.", "Go back.", or a verse number on its own. A
 * verse number only moves the screen within the passage being read, or on to
 * the verse after the one up (verseMeant; the console decides).
 */
export function cuesIn(text: string): VoiceCommand[] {
  const out: VoiceCommand[] = [];
  for (const s of sentences(text)) {
    if (new RegExp(String.raw`\b(?:next|previous|prev)\s+${VERSE_WORD}\b`, "i").test(s)) continue; // "next verse": already acted on as it was heard
    if (/\bverse\b/i.test(s) && !/^\W*verse\b/i.test(s)) continue;
    if (NEXT.test(s)) out.push("next");
    else if (PREV.test(s) || BACK.test(s)) out.push("prev");
    else {
      const n = verseNumber(s);
      const said = n !== null ? { verse: n } : numberSaid(s);
      if (said) out.push(said);
    }
  }
  return out;
}
