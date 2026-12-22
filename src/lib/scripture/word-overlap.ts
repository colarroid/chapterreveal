// How much of what the preacher said is in a verse, word for word: the
// second half of finding a verse put in the preacher's own words. The
// meaning model (lib/scripture/verse-match.ts) finds verses that sound like
// the line; this checks their words. "David grew stronger and stronger"
// sounded more like four other verses than 2 Samuel 3:1 ("David waxed
// stronger and stronger"), and its words are that verse's.
//
// Measured on the 95 hand-labelled lines of eight sermons (2026-11-30):
// the right verse first went from 30 to 40 of 60 at no more false cards,
// with the words of the KJV and a modern translation (36 of 60 with the
// KJV alone); on 22 sermons it wasn't tuned on, labelled blind, 403 of 466
// lines of scripture against 305 (lib/scripture/verse-match.ts). Only the
// translations the console already has loaded are read; nothing more is
// downloaded.

import { doing } from "@/lib/live/stalls";
import type { Translation } from "./bible";

/** Old forms said in today's words, so a KJV verse matches what's said. */
const OLD: Record<string, string> = {
  thee: "you",
  thou: "you",
  ye: "you",
  thy: "your",
  thine: "your",
  hath: "has",
  hast: "have",
  doth: "does",
  dost: "do",
  saith: "says",
  unto: "to",
  waxed: "grew",
  wax: "grow",
  shalt: "shall",
  wilt: "will",
  art: "are",
  spake: "spoke",
  sware: "swore",
  brethren: "brothers",
  nigh: "near",
};

/** Words that say nothing about which verse it is. */
const STOP = new Set(
  "a an the and or but of to in on at for with by from is are was were be been am i you he she it we they me him her us them my your his its our their this that these those so as if not no do does did have has had will shall would should can could may might must there here what which who whom whose when where why how all any some then than also just very o oh yea lo".split(
    " ",
  ),
);

const stem = (w: string) => w.replace(/(eth|est)$/, "").replace(/(ing|ed|es|s)$/, "");
const words = (t: string) =>
  t
    .toLowerCase()
    .replace(/[’']s\b/g, "")
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => OLD[w] ?? w);
/** The words of `t` that could tell one verse from another, stemmed. */
export const contentWords = (t: string) => words(t).filter((w) => !STOP.has(w) && w.length > 1).map(stem);

/** Verses worked through between pauses while building, so the console never stalls. */
const BUILD_STEP = 3000;

/** How rare each word is across the Bible (in the translations given), for weighing what's shared. */
export class WordOverlap {
  constructor(
    private readonly bibles: Translation[],
    private readonly df: Map<string, number>,
    private readonly verses: number,
  ) {}

  /** Counted here a few thousand verses at a time, giving way in between (on another thread: lib/workers/away.ts). */
  static async build(bibles: Translation[], pause: () => Promise<void> = () => new Promise((r) => setTimeout(r, 0))): Promise<WordOverlap> {
    const counted = await WordOverlap.count(bibles, pause).finally(doing("word overlap"));
    return new WordOverlap(bibles, counted.df, counted.verses);
  }

  /** In how many verses each word is, and how many verses there are. */
  static async count(bibles: Pick<Translation, "books">[], pause: () => Promise<void>): Promise<{ df: Map<string, number>; verses: number }> {
    const df = new Map<string, number>();
    const first = bibles[0];
    let verses = 0;
    let since = 0;
    for (let b = 0; b < (first?.books.length ?? 0); b++) {
      const chapters = first.books[b] ?? [];
      for (let c = 0; c < chapters.length; c++) {
        for (let v = 0; v < (chapters[c] ?? []).length; v++) {
          const seen = new Set<string>();
          for (const t of bibles) for (const w of contentWords(t.books[b]?.[c]?.[v] ?? "")) seen.add(w);
          for (const w of seen) df.set(w, (df.get(w) ?? 0) + 1);
          verses++;
          if (++since >= BUILD_STEP) {
            since = 0;
            await pause();
          }
        }
      }
    }
    return { df, verses };
  }

  private idf(w: string) {
    return Math.log((this.verses + 1) / ((this.df.get(w) ?? 0) + 1));
  }

  /**
   * Of the words said that could pick out a verse, the share (weighed by how
   * rare each is) found in this verse, in whichever translation has most: 0
   * to 1.
   */
  cover(text: string, ref: { book: number; chapter: number; verse: number }): number {
    const said = [...new Set(contentWords(text))];
    const total = said.reduce((s, w) => s + this.idf(w), 0);
    if (!total) return 0;
    let best = 0;
    for (const t of this.bibles) {
      const verse = t.books[ref.book]?.[ref.chapter - 1]?.[ref.verse - 1];
      if (!verse) continue;
      const has = new Set(contentWords(verse));
      best = Math.max(best, said.reduce((s, w) => s + (has.has(w) ? this.idf(w) : 0), 0) / total);
    }
    return best;
  }
}
