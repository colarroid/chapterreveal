// Word study: the Hebrew or Greek word behind a verse's English, and what it
// means. The data (public/bibles/words-1.json, built by
// scripts/build-word-study.mjs) tags the KJV's words with Strong's numbers;
// a word in another translation is found when the KJV's verse has it too.
// Kept offline with the Bibles, so it works without the internet.
import { soundKey } from "@/lib/songs/matcher";
import { BIBLE_CACHE, bookName, fetchBible, type Slide } from "./bible";

const URL = "/bibles/words-1.json";

export interface WordData {
  credit: string;
  /** "H7456": [lemma, transliteration, gloss, meaning]. */
  lex: Record<string, [string, string, string, string]>;
  /** [book][chapter][verse]: "humbled 6031|hunger 7456|…". */
  tags: string[][][];
}

export interface WordEntry {
  /** "H7456". */
  strong: string;
  lemma: string;
  xlit: string;
  gloss: string;
  meaning: string;
  lang: "hebrew" | "greek";
}

export interface WordStudy {
  credit: string;
  /** The verse's words that can be looked up, lower case, to their Strong's number. */
  wordsIn(book: number, chapter: number, verse: number): ReadonlyMap<string, string>;
  entry(strong: string): WordEntry | null;
  /**
   * A Hebrew or Greek word said aloud by name ("exousia"), from the whole
   * lexicon, not only the verse: its Strong's number, or null. `prefer`
   * picks the language when both have the word.
   */
  bySaid(said: string, prefer: "H" | "G"): string | null;
}

/** "agapē", "ra·ev" or what the transcriber wrote, as plain letters, to compare by. */
export const spokenForm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
/** Shorter names say too little ("ho", "kai") to look up from anywhere. */
const MIN_SAID = 5;

/** How many letters differ between two words (added, dropped or changed). */
function letters(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

let loading: Promise<WordStudy> | null = null;

/** The word-study data, fetched once per page load (and kept offline after the first time). */
export function loadWordStudy(): Promise<WordStudy> {
  if (!loading) {
    loading = fetchBible(URL)
      .then(async (r) => {
        if (!r.ok) throw new Error("Could not load word study");
        return studyFrom((await r.json()) as WordData);
      })
      .catch((e) => {
        loading = null;
        throw e;
      });
  }
  return loading;
}

/** Puts the data in the offline store without reading it. */
export async function warmWordStudy(): Promise<void> {
  if (loading || typeof caches === "undefined") return;
  const store = await caches.open(BIBLE_CACHE).catch(() => null);
  if (!store || (await store.match(URL))) return;
  const res = await fetch(URL, { priority: "low" } as RequestInit);
  if (res.ok) await store.put(URL, res);
}

/** The lookups over the data as loaded (exported for tests). */
export function studyFrom(data: WordData): WordStudy {
  const verses = new Map<string, ReadonlyMap<string, string>>();
  // Every word by how it's said, built the first time a name is looked up.
  let said: { exact: Map<string, string[]>; alike: Map<string, string[]> } | null = null;
  const index = () => {
    if (said) return said;
    said = { exact: new Map(), alike: new Map() };
    for (const [strong, e] of Object.entries(data.lex)) {
      const k = spokenForm(e[1]);
      if (k.length < MIN_SAID) continue;
      said.exact.set(k, [...(said.exact.get(k) ?? []), strong]);
      const a = k[0] + soundKey(k);
      said.alike.set(a, [...(said.alike.get(a) ?? []), strong]);
    }
    return said;
  };
  return {
    credit: data.credit,
    wordsIn(book, chapter, verse) {
      const key = `${book}.${chapter}.${verse}`;
      let words = verses.get(key);
      if (!words) {
        // Genesis to Malachi (the first 39) are Hebrew; the rest Greek.
        const prefix = book < 39 ? "H" : "G";
        const tagged = data.tags[book]?.[chapter - 1]?.[verse - 1] ?? "";
        words = new Map(tagged ? tagged.split("|").map((p) => [p.slice(0, p.indexOf(" ")), prefix + p.slice(p.indexOf(" ") + 1)] as const) : []);
        verses.set(key, words);
      }
      return words;
    },
    entry(strong) {
      const e = data.lex[strong];
      if (!e) return null;
      return { strong, lemma: e[0], xlit: e[1], gloss: e[2], meaning: e[3], lang: strong.startsWith("H") ? "hebrew" : "greek" };
    },
    bySaid(heard, prefer) {
      const k = spokenForm(heard);
      if (k.length < MIN_SAID) return null;
      const { exact, alike } = index();
      // Exactly as written, else the closest that sounds the same and is
      // at most two letters off ("exusia" for "exousia").
      const first = (list: string[]) =>
        // The language asked about first, then the lowest number (the root word).
        [...list].sort((a, b) => (a[0] === prefer ? 0 : 1) - (b[0] === prefer ? 0 : 1) || Number(a.slice(1)) - Number(b.slice(1)))[0];
      const same = exact.get(k);
      if (same?.length) return first(same);
      const near = (alike.get(k[0] + soundKey(k)) ?? []).map((s) => ({ s, d: letters(k, spokenForm(data.lex[s][1])) })).filter((x) => x.d <= 2);
      if (!near.length) return null;
      const best = Math.min(...near.map((x) => x.d));
      return first(near.filter((x) => x.d === best).map((x) => x.s));
    },
  };
}

/** How a word is matched to the tags: lower case, curly apostrophes straightened. */
export const wordKey = (w: string) => w.toLowerCase().replace(/’/g, "'");

/**
 * A word looked up by name, not from the verse: its meaning in a word as
 * the heading, "Greek word" or "Hebrew word" as the label, kept under the
 * verse on screen (`verse`) so stepping on carries on from there.
 */
export function lexiconSlide(e: WordEntry, verse: number, credit: string): Slide {
  return {
    kind: "word",
    label: e.lang === "hebrew" ? "Hebrew word" : "Greek word",
    heading: e.gloss,
    lines: [{ verse, text: e.meaning || e.gloss }],
    translation: "",
    copyright: credit,
    word: { lemma: e.lemma, xlit: e.xlit, strong: e.strong, gloss: e.gloss, lang: e.lang },
  };
}

/**
 * The slide for a word: the English word as the heading, the meaning as the
 * line (kept under the verse's number, so stepping on goes to the next verse).
 */
export function wordSlide(e: WordEntry, english: string, book: number, chapter: number, verse: number, credit: string): Slide {
  return {
    kind: "word",
    label: `${bookName(book)} ${chapter}:${verse}`,
    heading: english,
    lines: [{ verse, text: e.meaning || e.gloss }],
    translation: "",
    copyright: credit,
    word: { lemma: e.lemma, xlit: e.xlit, strong: e.strong, gloss: e.gloss, lang: e.lang },
  };
}
