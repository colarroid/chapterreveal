// What the offline speech model (lib/live/local-listen.ts) tends to mishear
// in a sermon, put right before the console reads it for verses. Only its
// words go through here; the online transcriber's don't need it.
//
// Found by running a whole service through it and comparing the verses
// found with the online transcript's (Pastor Poju Oyemade, 2026-11-22):
// "Luke 1:79" came out "look 179", "Luke 17:14" "look 1714", "Psalm 4:7"
// "some four for seven", "Ezekiel 3:9" "a z-kel 3 and verse 9". Each fix
// needs the numbers of a reference right after it, so "look at verse 4" or
// "some things" are left alone.

import { BOOKS } from "@/lib/scripture/books";

const UNITS = "one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen";
const TENS = "twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety";
/** A number as the model writes it: digits, or words ("twenty-three", "a hundred and nineteen"). */
const NUM = `(?:\\d+|(?:(?:a|one)[\\s-]+hundred(?:[\\s-]+and)?[\\s-]+)?(?:(?:${TENS})(?:[\\s-]+(?:${UNITS}))?|${UNITS})|(?:a|one)[\\s-]+hundred)`;
/** Chapter and verse after a book: "17:14", "4 for 7", "3 and verse 9", "chapter 5". */
const REF_AFTER = `\\s+(?:chapter\\s+${NUM}|\\d{3,4}\\b|${NUM}\\s*(?::|,|\\s(?:and\\s+)?verse\\s|\\sfor\\s)\\s*${NUM})`;

const FIXES: [RegExp, string][] = [
  // "a z-kel", "zekel": Ezekiel, wherever it's heard (no other word sounds like it).
  [/\b(?:an?\s+)?(?:z-?kel|zkel|zekel|ezekel|ezikiel|isikel|ezequiel)\b/gi, "Ezekiel"],
  // "look 179", "look chapter 17": Luke.
  [new RegExp(`\\blook(?=${REF_AFTER})`, "gi"), "Luke"],
  // "some four for seven": Psalm.
  [new RegExp(`\\b(?:some|sam|palm|sum)(?=${REF_AFTER})`, "gi"), "Psalm"],
];

/** Book names as heard, longest first, for "for" between a chapter and verse. */
const BOOK_WORDS = [...new Set(BOOKS.flatMap((b) => [b.name.toLowerCase(), ...b.spoken]))].sort((a, b) => b.length - a.length);
const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
const FOR_AS_VERSE = new RegExp(`\\b(?<book>${BOOK_WORDS.map(escape).join("|")})\\s+(?<ch>${NUM})\\s+for\\s+(?<v>${NUM})\\b`, "gi");

/** The offline model's words, with its usual slips over references put right. */
export function fixHeard(text: string): string {
  let out = text;
  for (const [re, to] of FIXES) out = out.replace(re, to);
  // "Psalm 4 for 7": the "verse" heard as "for".
  out = out.replace(FOR_AS_VERSE, (...m) => {
    const g = m[m.length - 1] as { book: string; ch: string; v: string };
    return `${g.book} ${g.ch} verse ${g.v}`;
  });
  return out;
}
