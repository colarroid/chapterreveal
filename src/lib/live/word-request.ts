// A preacher asking what a word means in the original: "the word hunger
// here, in the Hebrew", "what does charity mean in the Greek?", "the Greek
// word is agape". Found in the live transcript against the words of the verse
// on screen (lib/scripture/words.ts), so only a word that's in the verse, and
// only with Hebrew, Greek or "the original" said, ever counts.
import type { WordEntry } from "@/lib/scripture/words";
import { soundKey } from "@/lib/songs/matcher";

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
// "Hebrews" is how the transcriber often writes "Hebrew" ("bread in
// Hebrews"), but it's also the book. Only "in Hebrews", "Greek, Hebrews"
// with no chapter number after it counts: "taken from the Hebrews." (its
// chapter in the next line) put a Hebrew word on Habitat's screen
// (2026-11-15).
const NUMBER = /^(\d+|chapter|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty)$/;
const isCue = (tokens: string[], i: number) =>
  CUE.test(tokens[i]) || (tokens[i] === "hebrews" && !NUMBER.test(tokens[i + 1] ?? "") && (tokens[i - 1] === "in" || CUE.test(tokens[i - 1] ?? "")));
/** The question's own words, never taken for a misheard word of the verse ("mean" isn't "manna"). */
const ASKING = new Set(["mean", "means", "meaning", "meant", "see", "seen", "say", "says", "said", "word", "words", "let", "lets", "can", "does", "show", "look", "tell", "there", "here", "what", "now"]);
/** Words in nearly every verse: asked about only when nothing else is. */
const EVERYWHERE = new Set(["god", "lord", "jesus", "christ"]);
/** How far from "Hebrew" (in words) the word asked about can be. */
const BEFORE = 10;
const AFTER = 6;
/** Words that point at the next one: "the word hunger", "translated love". */
const POINTERS = new Set(["word", "for", "translated", "rendered", "is", "mean", "means", "meaning", "say", "says"]);
/** "Of" points too, but only after these: "the Greek of evidence", "meaning of grace" (not "lamp of God"). */
const OF_AFTER = new Set(["greek", "hebrew", "hebrews", "aramaic", "original", "meaning", "word"]);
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
    if (isCue(tokens, i)) {
      cue = i;
      break;
    }
  if (cue < 0) return null;

  // Every word of the verse, and the Hebrew or Greek words as said aloud.
  const english = new Map<string, { strong: string; verse: number }>();
  // And by sound, for a misheard word ("sin" for "seen").
  const alike = new Map<string, { english: string; strong: string; verse: number }>();
  const spoken = new Map<string, { english: string; strong: string; verse: number }>();
  for (const { verse, words } of verses)
    for (const [w, strong] of words) {
      if (!english.has(w)) english.set(w, { strong, verse });
      if (w.length > 2 && !alike.has(soundKey(w))) alike.set(soundKey(w), { english: w, strong, verse });
      const said = plain(entry(strong)?.xlit ?? "");
      if (said.length >= 3 && !spoken.has(said)) spoken.set(said, { english: w, strong, verse });
    }

  let best: { req: WordRequest; score: number } | null = null;
  for (let i = Math.max(0, cue - BEFORE); i <= Math.min(tokens.length - 1, cue + AFTER); i++) {
    const t = tokens[i];
    if (i === cue || SKIP.has(t)) continue;
    if (isCue(tokens, i)) continue;
    let req: WordRequest | null = null;
    const hit = english.get(t);
    const said = hit ? undefined : spoken.get(plain(t));
    // Misheard: sounds the same, starts the same, about as long.
    const like = hit || said || t.length < 3 || ASKING.has(t) ? undefined : alike.get(soundKey(t));
    const heardAs = like && like.english[0] === t[0] && Math.abs(like.english.length - t.length) <= 2 ? like : undefined;
    if (hit) req = { english: t, ...hit };
    else if (said) req = said;
    else if (heardAs) req = heardAs;
    if (!req) continue;
    // Pointed at ("the word hunger") beats near; the Hebrew or Greek said
    // aloud beats both; a word only like one in the verse counts for less;
    // "word", "God" and "Lord" only when nothing else is asked about.
    const pointed = i > 0 && (POINTERS.has(tokens[i - 1]) || (tokens[i - 1] === "of" && OF_AFTER.has(tokens[i - 2] ?? "")));
    const score =
      (said ? 30 : 0) + (pointed ? 20 : 0) - (heardAs ? 8 : 0) - Math.abs(i - cue) - (t === "word" ? 50 : 0) - (EVERYWHERE.has(req.english) ? 15 : 0);
    if (!best || score > best.score) best = { req, score };
  }
  return best?.req ?? null;
}

/**
 * A Hebrew or Greek word asked about by name when it isn't in the verse on
 * screen ("Exousia, in Greek"): its Strong's number from the whole lexicon
 * (`bySaid`, lib/scripture/words.ts), or null. Still only with "Hebrew",
 * "Greek" or "the original" said near it.
 */
export function findLexiconRequest(text: string, bySaid: (said: string) => string | null): string | null {
  const tokens = text.toLowerCase().replace(/’/g, "'").match(/[a-z]+(?:'[a-z]+)?/g) ?? [];
  let cue = -1;
  for (let i = tokens.length - 1; i >= 0; i--)
    if (isCue(tokens, i)) {
      cue = i;
      break;
    }
  if (cue < 0) return null;
  // The name said right beside "Greek" ("In Greek, Exousia", "Exusia in
  // Greek") or pointed at ("the Greek word agape"): any English word near
  // "Hebrew" can be a few letters off some word in the whole lexicon
  // ("taken" and ta·khan), so nothing further away counts.
  const between = (a: number, b: number) => tokens.slice(Math.min(a, b) + 1, Math.max(a, b)).filter((t) => !BRIDGE.has(t)).length;
  const near = [];
  for (let i = Math.max(0, cue - BEFORE); i <= Math.min(tokens.length - 1, cue + AFTER); i++) {
    if (i === cue) continue;
    const pointed = i > 0 && NAMING.has(tokens[i - 1]);
    if (between(i, cue) === 0 || pointed) near.push(i);
  }
  near.sort((a, b) => Math.abs(a - cue) - Math.abs(b - cue));
  for (const i of near) {
    const t = tokens[i];
    if (SKIP.has(t) || ASKING.has(t) || isCue(tokens, i)) continue;
    const strong = bySaid(t);
    if (strong) return strong;
  }
  return null;
}

/** Between a name and "Greek" without separating them: "Exusia in Greek", "In the Greek, exousia". */
const BRIDGE = new Set(["in", "the", "a", "an"]);
/** Words that name the next one: "the Greek word agape", "it is exousia", "called agape". */
const NAMING = new Set(["word", "is", "called", "means"]);
