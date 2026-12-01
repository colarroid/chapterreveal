// What the offline speech model (lib/live/local-listen.ts) tends to mishear
// in a sermon, put right before the console reads it for verses. Only its
// words go through here; the online transcriber's don't need it.
//
// Found by running a whole service through it and comparing the verses
// found with the online transcript's (Pastor Poju Oyemade, 2026-11-22):
// "Luke 1:79" came out "look 179", "Luke 17:14" "look 1714", "Psalm 4:7"
// "some four for seven", "Ezekiel 3:9" "a z-kel 3 and verse 9". And at The
// Habitat Church (2026-11-29, a whole service heard on the computer): "Hosea
// 10:12" as "osseus chapter 10 verse 12" and "osia 10 12", "Luke chapter 8
// verse 14" as "Luch after 8 was 14". And "2 vs 11", and "verse twenty,
// to twenty-four" (a range cut at its comma). Each fix needs the numbers of a
// reference right after it, so "look at verse 4" or "some things" are left
// alone.

import { BOOKS } from "@/lib/scripture/books";

const UNITS = "one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen";
const TENS = "twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety";
/** A number as the model writes it: digits, or words ("twenty-three", "a hundred and nineteen"). */
const NUM = `(?:\\d+|(?:(?:a|one)[\\s-]+hundred(?:[\\s-]+and)?[\\s-]+)?(?:(?:${TENS})(?:[\\s-]+(?:${UNITS}))?|${UNITS})|(?:a|one)[\\s-]+hundred)`;
/** Chapter and verse after a book: "17:14", "4 for 7", "3 and verse 9", "chapter 5". */
const REF_AFTER = `\\s+(?:chapter\\s+${NUM}|\\d{3,4}\\b|${NUM}\\s*(?::|,|\\s(?:and\\s+)?verse\\s|\\sfor\\s)\\s*${NUM})`;
/** As REF_AFTER, or two numbers alone ("osia 10 12"): for words that are never anything but a book. */
const REF_OR_PAIR = `(?:${REF_AFTER}|\\s+${NUM}\\s+${NUM}\\b)`;

const FIXES: [RegExp, string][] = [
  // "a z-kel", "zekel": Ezekiel, wherever it's heard (no other word sounds like it).
  [/\b(?:an?\s+)?(?:z-?kel|zkel|zekel|ezekel|ezikiel|isikel|ezequiel)\b/gi, "Ezekiel"],
  // "osseus chapter 10", "osia 10 12": Hosea.
  [new RegExp(`\\b(?:osseus|osia|ossia|osea|hosia|hoseah|hoshea)(?=${REF_OR_PAIR})`, "gi"), "Hosea"],
  // "Luch after 8": Luke (no other word sounds like it).
  [/\bluch\b/gi, "Luke"],
  // "look 179", "look chapter 17": Luke.
  [new RegExp(`\\blook(?=${REF_AFTER})`, "gi"), "Luke"],
  // "some four for seven": Psalm.
  [new RegExp(`\\b(?:some|sam|palm|sum)(?=${REF_AFTER})`, "gi"), "Psalm"],
];

/** Book names as heard, longest first, for "for" between a chapter and verse. */
const BOOK_WORDS = [...new Set(BOOKS.flatMap((b) => [b.name.toLowerCase(), ...b.spoken]))].sort((a, b) => b.length - a.length);
const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
const AFTER_AS_CHAPTER = new RegExp(`\\b(?<book>${BOOK_WORDS.map(escape).join("|")})\\s+after\\s+(?<ch>${NUM})\\b`, "gi");
const FOR_AS_VERSE = new RegExp(`\\b(?<book>${BOOK_WORDS.map(escape).join("|")})\\s+(?<ch>${NUM})\\s+for\\s+(?<v>${NUM})\\b`, "gi");

/** The offline model's words, with its usual slips over references put right. */
export function fixHeard(text: string): string {
  let out = text;
  for (const [re, to] of FIXES) out = out.replace(re, to);
  // "Luke after 8 was 14": "chapter" heard as "after", right after a book.
  out = out.replace(AFTER_AS_CHAPTER, (...m) => {
    const g = m[m.length - 1] as { book: string; ch: string };
    return `${g.book} chapter ${g.ch}`;
  });
  // "chapter 8 was 14": "verse" heard as "was", between a chapter and its verse.
  out = out.replace(new RegExp(`\\b(chapter\\s+${NUM})\\s+was\\s+(${NUM})\\b`, "gi"), "$1 verse $2");
  // "2 vs 11": "verse" written as "vs", between two numbers.
  out = out.replace(new RegExp(`\\b(${NUM})\\s+vs\\.?\\s+(${NUM})\\b`, "gi"), "$1 verse $2");
  // "verse twenty, to twenty-four": a pause written as a comma inside a range, which cut it to its first verse (Acts 20:20-24, 2026-11-22).
  out = out.replace(new RegExp(`\\b(verses?\\s+${NUM}),\\s+(to|through|till)\\s+(${NUM})\\b`, "gi"), "$1 $2 $3");
  // "Psalm 4 for 7": the "verse" heard as "for".
  out = out.replace(FOR_AS_VERSE, (...m) => {
    const g = m[m.length - 1] as { book: string; ch: string; v: string };
    return `${g.book} ${g.ch} verse ${g.v}`;
  });
  return out;
}
