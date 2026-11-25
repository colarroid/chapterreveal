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

/** Move one verse on or back, or to a verse of the passage being read. */
export type VoiceCommand = "next" | "prev" | { verse: number };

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

/**
 * The short cues in a finished line: "Next.", "Next, next." (once), "Let's
 * go to the next one.", "Go back one.", "Go back.", or a verse number on its own. A
 * verse number only moves the screen within the passage being read (the
 * console decides that).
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
      if (n !== null) out.push({ verse: n });
    }
  }
  return out;
}
