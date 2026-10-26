// A preacher asking what a word means in the original: "the word hunger
// here, in the Hebrew", "what does charity mean in the Greek?", "the Greek
// word is agape". Found in the live transcript against the words of the verse
// on screen (lib/scripture/words.ts), so only a word that's in the verse, and
// only with Hebrew, Greek or "the original" said, ever counts.
import type { WordEntry } from "@/lib/scripture/words";

export interface WordRequest {
  /** The verse's English word ("hunger"). */
  english: string;
  /** Its Strong's number ("H7456"). */
  strong: string;
  verse: number;
}

/** The verse (or verses) on screen and their words, as wordsIn gives them. */
export interface VerseWords {
  verse: number;
  words: ReadonlyMap<string, string>;
}

const CUE = /^(hebrew|greek|aramaic|original)$/;
/** How far from "Hebrew" (in words) the word asked about can be. */
const BEFORE = 10;
const AFTER = 6;
/** Words that point at the next one: "the word hunger", "translated love", "meaning of grace". */
const POINTERS = new Set(["word", "for", "translated", "rendered", "of", "is", "mean", "means", "meaning", "say", "says"]);
// Too common to be what's asked about ("the word in the Hebrew…").
const SKIP = new Set(
  "a an and are as at be but by did do for from had has have he her him his i in is it its me my not of on or our out shall she so that the thee their them there they this thou thy to unto up us was we were what which who will with ye you your".split(" "),
);

/** "agapē" and "ra·ev" as they'd be spoken: plain letters only. */
const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");

/**
 * The word asked about in `text` (the latest request in it), or null. A word
 * the verse has (said in English, or as the Hebrew or Greek itself) near
 * "Hebrew", "Greek" or "original".
 */
export function findWordRequest(text: string, verses: VerseWords[], entry: (strong: string) => WordEntry | null): WordRequest | null {
  const tokens = text.toLowerCase().replace(/’/g, "'").match(/[a-z]+(?:'[a-z]+)?/g) ?? [];
  let cue = -1;
  for (let i = tokens.length - 1; i >= 0; i--)
    if (CUE.test(tokens[i])) {
      cue = i;
      break;
    }
  if (cue < 0) return null;

  // Every word of the verse, and the Hebrew or Greek words as said aloud.
  const english = new Map<string, { strong: string; verse: number }>();
  const spoken = new Map<string, { english: string; strong: string; verse: number }>();
  for (const { verse, words } of verses)
    for (const [w, strong] of words) {
      if (!english.has(w)) english.set(w, { strong, verse });
      const said = plain(entry(strong)?.xlit ?? "");
      if (said.length >= 3 && !spoken.has(said)) spoken.set(said, { english: w, strong, verse });
    }

  let best: { req: WordRequest; score: number } | null = null;
  for (let i = Math.max(0, cue - BEFORE); i <= Math.min(tokens.length - 1, cue + AFTER); i++) {
    const t = tokens[i];
    if (i === cue || SKIP.has(t)) continue;
    let req: WordRequest | null = null;
    const hit = english.get(t);
    if (hit) req = { english: t, ...hit };
    else {
      const said = spoken.get(plain(t));
      if (said) req = said;
    }
    if (!req) continue;
    // Pointed at ("the word hunger") beats near; the Hebrew or Greek said
    // aloud beats both; "word" itself only when nothing else is asked about.
    const pointed = i > 0 && POINTERS.has(tokens[i - 1]);
    const score = (spoken.has(plain(t)) && !hit ? 30 : 0) + (pointed ? 20 : 0) - Math.abs(i - cue) - (t === "word" ? 50 : 0);
    if (!best || score > best.score) best = { req, score };
  }
  return best?.req ?? null;
}
