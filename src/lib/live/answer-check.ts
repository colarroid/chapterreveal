// An AI's answer to a question put to the church is shown only when the passage it gives backs it:
// one of the answer's own words is in the verse, or in the few around it. "Nathan, the prophet"
// (2 Samuel 12:7) is there; a made-up answer, or a real one with the wrong verse, mostly isn't.

import type { Translation } from "@/lib/scripture/bible";
import type { VerseRef } from "@/lib/scripture/parser";

const COMMON = new Set("the and for his her him she they them their that this with from was were are had have has who what when where which into unto upon god lord man men one people said because about after before not but all out did does it's its you your our".split(" "));
const NUMBERS: Record<string, string> = { "1": "one", "2": "two", "3": "three", "4": "four", "5": "five", "6": "six", "7": "seven", "8": "eight", "9": "nine", "10": "ten", "12": "twelve", "40": "forty" };
/** Verses either side that may hold the answer's words. */
const AROUND = 3;

const wordsOf = (t: string) => (t.toLowerCase().normalize("NFKD").replace(/æ/g, "ae").replace(/[\u0300-\u036f]/g, "").match(/[a-z]+|\d+/g) ?? []).map((w) => NUMBERS[w] ?? w);
/** The start of a word: "wept" and "weeping" differ, "forgive" and "forgiveth" don't. */
const start = (w: string) => w.slice(0, 5);

export function backedBy(answer: string, ref: VerseRef, bibles: Translation[]): boolean {
  if (ref.verseStart === undefined) return false;
  const said = wordsOf(answer).filter((w) => w.length > 2 && !COMMON.has(w));
  // "God", "the Lord": the answer is one of the common words itself.
  const want = new Set((said.length ? said : wordsOf(answer).filter((w) => w.length > 2)).map(start));
  if (!want.size) return false;
  return bibles.some((b) => {
    const chapter = b.books[ref.book]?.[ref.chapter - 1];
    if (!chapter?.[ref.verseStart! - 1]) return false;
    const text = chapter.slice(Math.max(0, ref.verseStart! - 1 - AROUND), (ref.verseEnd ?? ref.verseStart!) + AROUND).join(" ");
    return wordsOf(text).some((w) => want.has(start(w)));
  });
}
