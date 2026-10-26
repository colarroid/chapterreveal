// Word study: the Hebrew or Greek word behind a verse's English, and what it
// means. The data (public/bibles/words-1.json, built by
// scripts/build-word-study.mjs) tags the KJV's words with Strong's numbers;
// a word in another translation is found when the KJV's verse has it too.
// Kept offline with the Bibles, so it works without the internet.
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
  };
}

/** How a word is matched to the tags: lower case, curly apostrophes straightened. */
export const wordKey = (w: string) => w.toLowerCase().replace(/’/g, "'");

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
