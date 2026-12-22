// Where an answer's words are in the verse that gives it, to light them up on the screen when the
// operator shows the verse: "please him" in Hebrews 11:6. An answer in other words than the verse's
// lights up the longest run of them it has ("Nathan the prophet": "Nathan"), or nothing.

import { numbersIn } from "./numbers-in";

const WORD = /[\p{L}\p{N}]+(?:['’]\p{L}+)*/gu;
/** Alone, these light up nothing worth reading. */
const SMALL = new Set("a an the and or but nor so of to in on at by for from with as is are was were be been am do did not no his her him he she it its they them their thy thee thou you your my me i we us our who whom which that this unto upon into shall will years year days day times old".split(" "));
/** Digits as the verse has them: "16 years" lights up "sixteen years". */
const ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(" ");
const key = (w: string) => (/^\d+$/.test(w) && ONES[Number(w)]) || w.toLowerCase().replace(/’/g, "'");

/** The answer's place in `text` as [start, end), or null. */
export function markIn(text: string, answer: string): [number, number] | null {
  const said = (answer.match(WORD) ?? []).map(key);
  const words = [...text.matchAll(WORD)].map((m) => ({ w: key(m[0]), at: m.index, end: m.index + m[0].length }));
  let best: { from: number; n: number } | null = null;
  for (let i = 0; i < words.length; i++)
    for (let j = 0; j < said.length; j++) {
      let n = 0;
      while (i + n < words.length && j + n < said.length && words[i + n].w === said[j + n]) n++;
      // Not a run of small words only, unless they're the whole answer.
      if (!n || (n < said.length && said.slice(j, j + n).every((w) => SMALL.has(w)))) continue;
      if (!best || n > best.n) best = { from: i, n };
    }
  // A number written another way ("twenty-nine" for "nine and twenty"): that number, never the words around it.
  if (!best || best.n < said.length) {
    const wanted = numbersIn(answer);
    if (wanted.size) {
      for (let n = 1; n <= 8; n++)
        for (let i = 0; i + n <= words.length; i++) {
          const there = [...numbersIn(text.slice(words[i].at, words[i + n - 1].end))];
          if (there.length !== 1 || !wanted.has(there[0])) continue;
          // As far as the number goes ("twenty" isn't "twenty and five").
          const wider = [...numbersIn(text.slice(words[Math.max(0, i - 2)].at, words[Math.min(words.length - 1, i + n + 1)].end))];
          if (wider.includes(there[0])) return [words[i].at, words[i + n - 1].end];
        }
      return null;
    }
  }
  if (!best) return null;
  // A partial match starts and ends on a word that says something: "Nathan", not "Nathan the".
  let [a, b] = [best.from, best.from + best.n - 1];
  if (best.n < said.length) {
    while (a < b && SMALL.has(words[a].w)) a++;
    while (b > a && SMALL.has(words[b].w)) b--;
  }
  return [words[a].at, words[b].end];
}
