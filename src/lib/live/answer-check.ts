// An AI's answer to a question put to the church is shown only when the passage it gives backs it:
// one of the answer's own words is in the verse, or in the few around it. "Nathan, the prophet"
// (2 Samuel 12:7) is there (a name, anywhere in its chapter); a made-up answer, or a real one with the wrong verse, mostly isn't. An
// answer with a number in it needs that number there: "12 years" isn't backed by "sixteen years".

import { numbersIn } from "@/lib/scripture/numbers-in";
import type { Translation } from "@/lib/scripture/bible";
import type { VerseRef } from "@/lib/scripture/parser";

const COMMON = new Set("the and for his her him she they them their that this with from was were are had have has who what when where which into unto upon god lord man men one people said because about after before not but all out did does it's its you your our".split(" "));
/** Verses either side that may hold the answer's words. */
const AROUND = 3;

const wordsOf = (t: string) => (t.toLowerCase().normalize("NFKD").replace(/æ/g, "ae").replace(/[\u0300-\u036f]/g, "").match(/[a-z]+|\d+/g) ?? []);
/** The start of a word: "wept" and "weeping" differ, "forgive" and "forgiveth" don't. */
const start = (w: string) => w.slice(0, 5);

/** "No single person; several economists": the AI has no answer, said as if it were one. */
export const saysNothing = (answer: string) => /^(?:no\b|none\b|not\b|nobody|unknown|unclear|uncertain|unsure|several|multiple|various|many\b|it depends|i\b)/i.test(answer.trim());

export function backedBy(answer: string, ref: VerseRef, bibles: Translation[]): boolean {
  if (ref.verseStart === undefined) return false;
  const said = wordsOf(answer).filter((w) => w.length > 2 && !COMMON.has(w));
  // "God", "the Lord": the answer is one of the common words itself.
  const want = new Set((said.length ? said : wordsOf(answer).filter((w) => w.length > 2)).map(start));
  if (!want.size && !numbersIn(answer).size) return false;
  const numbers = [...numbersIn(answer)];
  return bibles.some((b) => {
    const chapter = b.books[ref.book]?.[ref.chapter - 1];
    if (!chapter?.[ref.verseStart! - 1]) return false;
    const text = chapter.slice(Math.max(0, ref.verseStart! - 1 - AROUND), (ref.verseEnd ?? ref.verseStart!) + AROUND).join(" ");
    if (numbers.length) {
      const there = numbersIn(text);
      return numbers.every((n) => there.has(n));
    }
    if (wordsOf(text).some((w) => want.has(start(w)))) return true;
    // A name may be a way off: Daniel 6:16 says "the king", Darius is in verses 9 and 25.
    const names = (answer.match(/\b[A-Z][a-z]{3,}/g) ?? []).map((n) => n.toLowerCase()).filter((n) => !COMMON.has(n));
    const there = new Set(wordsOf(chapter.join(" ")));
    return names.length > 0 && names.every((n) => there.has(n));
  });
}
