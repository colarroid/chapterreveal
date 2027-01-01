// Rule-based detection of explicit Bible references in transcript text.
//
// Runs on every partial transcript, so it must be fast and must not need the
// network. It understands the ways a preacher cites scripture:
//   "John 3:16", "John chapter three verse sixteen", "John three sixteen",
//   "verses 16 to 18", "Proverbs 3, 5 and 6", "first Corinthians 13",
// and follow-ups that lean on the last reference: "verse 17",
// "go down to verse 20", "the same chapter, verse 20", "chapter 4 verse 2".

import { inOrder } from "./said-ways";
import { BOOKS, ORDINAL_WORDS } from "./books";
import { tokenize, type Token } from "./tokenize";

export interface VerseRef {
  book: number;
  chapter: number;
  verseStart?: number;
  verseEnd?: number;
}

export interface Detection {
  ref: VerseRef;
  /** Character offsets of the cited words in the parsed text. */
  start: number;
  end: number;
  /** 0 to 1. Clear chapter-and-verse citations score highest. */
  confidence: number;
  /**
   * "quote": recognised from the verse's own words, no reference said.
   * "paraphrase": the verse in the preacher's own words, found by the AI
   * (lib/live/paraphrase.ts): a card, and with Auto on shown by itself
   * (lib/live/auto-show.ts).
   */
  kind: "explicit" | "followup" | "quote" | "paraphrase";
  /** A quote recognised in another translation's wording (its id) than the one on screen: shown in it. */
  translation?: string;
  /** The story it was asked for by, not its reference (lib/scripture/stories.ts). */
  story?: string;
  /** One of the day's scriptures (lib/scripture/plan.ts): made Clear for it. */
  planned?: boolean;
  /** A Likely one the AI looked at and confirmed (lib/live/verify.ts). */
  checked?: boolean;
  /**
   * Said to correct the reference before it: "Luke fourteen one… Matthew, I
   * beg your pardon, Matthew eighteen one to four", "1 Timothy 6:12. Okay.
   * Sorry. Hebrews 11:13", "Revelation 3:2? Oh, eighteen rather". It
   * replaces what is on screen at once, not as the next of a list.
   */
  correction?: boolean;
  /**
   * A chapter on its own, asked for: "If you can help me go there,
   * Philippians two", "turn with me to Romans eight". With Auto on it goes up
   * at verse 1 while the preacher finds the verse (lib/scripture/chapter-find.ts).
   */
  asked?: boolean;
  /**
   * The verse described, found in the chapter just asked for and put up at
   * verse 1: goes up only while that chapter is (lib/live/auto-show.ts).
   */
  inChapterUp?: boolean;
  /**
   * Named in words this computer's own model heard while the connection was
   * down (lib/live/local-listen.ts). It mishears verse numbers more than the
   * online transcriber ("Isaiah 65:1" for 60:1), so it stays a card for the
   * operator to check (lib/live/auto-show.ts).
   */
  offline?: boolean;
}

/**
 * A reference that was said but isn't in the Bible ("2 Peter 4:7": 2 Peter
 * has three chapters). Nothing can show; the operator is told why.
 */
export interface Missing {
  book: number;
  chapter: number;
  verse?: number;
  start: number;
  end: number;
  /** "2 Peter has 3 chapters." */
  note: string;
}

export interface ParseContext {
  /** Book and chapter of the last reference, for follow-ups like "verse 17". */
  book?: number;
  chapter?: number;
  /** The first verse of the last reference, when it named one: what "sorry, seven" corrects. */
  verse?: number;
  /** A book named at the very end of the last text, waiting for its numbers. */
  pendingBook?: number;
  /**
   * The chapters named or read lately, newest first (the current one
   * included): a "verse N" whose words are another of these chapters' verse
   * N is that one's (lib/scripture/followup-words.ts).
   */
  recent?: [book: number, chapter: number][];
  /**
   * Whether the last reference was given lately (the console: within
   * CORRECT_WITHIN_MS). A number with "rather" or "sorry" corrects the
   * reference just given, not one from long ago: at Sons of God is Zion
   * (2026-12-13), "He's twenty sixteen. Twenty twenty six rather", years,
   * put up John 20:26 thirteen minutes after John 13. False: only a
   * reference earlier in the same words can be corrected that way.
   * Unset (replays, tests): as before.
   */
  fresh?: boolean;
}

/** A bare number corrects a reference given at most this long ago ("Oh, eighteen rather"). */
export const CORRECT_WITHIN_MS = 90_000;

/** How many chapters `recent` keeps. */
const RECENT_CHAPTERS = 6;
/** The context with `book` and `chapter` (when known) first in its recent chapters. */
function remember(recent: ParseContext["recent"], book: number | undefined, chapter: number | undefined): ParseContext["recent"] {
  if (book === undefined || chapter === undefined) return recent;
  return [[book, chapter] as [number, number], ...(recent ?? []).filter(([b, c]) => b !== book || c !== chapter)].slice(0, RECENT_CHAPTERS);
}

/**
 * A verse recognised from its words as it's read: follow-ups ("verse
 * seven") now mean its chapter, over the one last named, which may have been
 * misheard. At The Habitat Church (2026-11-25) "Genesis twenty six twenty
 * two, five, six" was heard for Genesis 22:6; Genesis 22:6 was read word for
 * word, and "Verse seven" still put up Genesis 26:7.
 */
export const READING_SETS_CHAPTER = 0.85;
export function contextAfterReading(ctx: ParseContext, read: { ref: VerseRef; confidence: number } | null | undefined): ParseContext {
  if (!read || read.confidence < READING_SETS_CHAPTER) return ctx;
  return { ...ctx, book: read.ref.book, chapter: read.ref.chapter, recent: remember(ctx.recent, read.ref.book, read.ref.chapter) };
}

/** Chapter and verse counts, read from whichever translation is loaded. */
export interface BibleShape {
  chapters(book: number): number;
  verses(book: number, chapter: number): number;
}

type Mode = "speech" | "search";

const CHAPTER_KW = new Set(["chapter", "chapters", "chap", "chp"]);
const VERSE_KW = new Set(["verse", "verses", "vs", "vss", "v", "vers", "ver", "vv"]);
/** "read twenty three": a verse of the chapter in hand, offered on a card (see READ_CONFIDENCE). */
const READ_KW = new Set(["read", "reading"]);
const READ_CONFIDENCE = 0.75;
/** After a number, words that count things: "read four scriptures", "two times", "five minutes". */
const COUNTED = new Set(["scriptures", "scripture", "passages", "passage", "times", "minutes", "things", "points", "chapters", "books", "of", "more", "different", "other", "people", "words", "lines", "pages", "verses"]);
/** After a number, words that make it a pause or a count, not a verse: "Luke one, one minute, I think verse thirty four" (City of Christ, 2026-11-19). */
const PAUSE_UNIT = new Set(["minute", "minutes", "moment", "second", "seconds", "sec", "time", "times", "more", "hour"]);
const RANGE_KW = new Set(["to", "till", "until", "through", "thru", "-", "–", "—"]);
const LIST_KW = new Set(["and", ","]);
/** "fifteen or so to twenty one": a verse said roughly, the range still goes on. */
const HEDGE = new Set(["so", "thereabouts", "something"]);
/** "From verse thirty one through" | "thirty five" (New Heritage, 2026-12-25, showed Luke 1:31-80 first): the end is still coming. */
const THROUGH = new Set(["through", "thru"]);
/** "from verse 27 downwards": to the end of the chapter. */
const ONWARD = new Set(["downwards", "downward", "onwards", "onward"]);
/** Where a sentence stops: "from verse 27." */
const STOP = new Set([".", "?", "!"]);
// Words a preacher puts between chapter and verse: "chapter 3 and verse 16",
// "chapter 3, from verse 16", "chapter 3 at verse 16".
const BRIDGE = new Set([",", ".", ";", "and", "from", "at", "number", "in", "the"]);

// ---------------------------------------------------------------------------
// Book name lookup

interface Alias {
  words: string[];
  book: number;
  ordinal?: 1 | 2 | 3;
}

function buildAliases(mode: Mode): Map<string, Alias[]> {
  const map = new Map<string, Alias[]>();
  const add = (phrase: string, book: number, ordinal?: 1 | 2 | 3) => {
    const words = phrase.toLowerCase().split(/\s+/);
    const list = map.get(words[0]) ?? [];
    if (!list.some((a) => a.book === book && a.words.join(" ") === words.join(" "))) {
      list.push({ words, book, ordinal });
    }
    map.set(words[0], list);
  };
  BOOKS.forEach((b, i) => {
    const forms = mode === "search" ? [...b.spoken, ...b.abbr, b.name.replace(/^\d /, "").toLowerCase()] : b.spoken;
    for (const f of forms) add(f, i, b.ordinal);
  });
  // Longest phrases first so "song of songs" beats "song".
  for (const list of map.values()) list.sort((a, b) => b.words.length - a.words.length);
  return map;
}

const ALIASES: Record<Mode, Map<string, Alias[]>> = {
  speech: buildAliases("speech"),
  search: buildAliases("search"),
};

function aliasAt(tokens: Token[], i: number, mode: Mode, bible: BibleShape, ordinal?: 1 | 2 | 3) {
  const list = ALIASES[mode].get(tokens[i]?.text ?? "");
  if (!list) return null;
  for (const a of list) {
    if ((a.ordinal ?? undefined) !== ordinal) continue;
    // The Deuterocanonical books count only with a Bible that has them: on a
    // 66-book Bible "Judith" or "Wisdom" is just a word.
    if (BOOKS[a.book].deutero && bible.chapters(a.book) === 0) continue;
    if (a.words.every((w, k) => tokens[i + k]?.text === w)) {
      return { book: a.book, end: i + a.words.length };
    }
  }
  return null;
}

/** A book name starting at token i. `end` is the index after its last token. */
function matchBook(tokens: Token[], i: number, mode: Mode, bible: BibleShape): { book: number; end: number } | null {
  const t = tokens[i];
  if (!t) return null;
  // Skip a leading "the book of".
  if (t.text === "book" && tokens[i + 1]?.text === "of") {
    return matchBook(tokens, i + 2, mode, bible);
  }
  const isRoman = t.text === "i" || t.text === "ii" || t.text === "iii";
  const ordinal = (!isRoman || mode === "search") ? ORDINAL_WORDS[t.text] : undefined;
  if (ordinal) {
    const m = aliasAt(tokens, i + 1, mode, bible, ordinal);
    if (m) return m;
    // "the first book of Samuel".
    if (tokens[i + 1]?.text === "book" && tokens[i + 2]?.text === "of") {
      const n = aliasAt(tokens, i + 3, mode, bible, ordinal);
      if (n) return n;
    }
  }
  return aliasAt(tokens, i, mode, bible);
}

// ---------------------------------------------------------------------------
// Chapter and verse grammar

interface NumberParse {
  chapter: number;
  verses: [number, number][];
  end: number; // index after the last consumed token
  colon: boolean;
  verseKw: boolean;
  chapterKw: boolean;
  adjacent: boolean; // "John 3 16" with nothing between
  clamped: boolean;
  /** A verse said that the chapter doesn't have. */
  pastEnd?: number;
  /** The chapter said with "hundred": one number, not digits run together (fixMergedDigits). */
  whole?: boolean;
}

const num = (t: Token | undefined) => t?.num;

/** True when a full reference (book plus chapter) starts at token i. */
function refStartsAt(tokens: Token[], i: number, mode: Mode, bible: BibleShape): boolean {
  const m = matchBook(tokens, i, mode, bible);
  if (!m) return false;
  return num(tokens[m.end]) !== undefined || CHAPTER_KW.has(tokens[m.end]?.text ?? "");
}

function parseNumbers(
  tokens: Token[],
  start: number,
  book: number,
  mode: Mode,
  bible: BibleShape,
): NumberParse | null {
  let k = start;
  const res: NumberParse = {
    chapter: 0, verses: [], end: start,
    colon: false, verseKw: false, chapterKw: false, adjacent: false, clamped: false,
  };
  const singleChapter = bible.chapters(book) === 1;

  if (CHAPTER_KW.has(tokens[k]?.text ?? "")) {
    res.chapterKw = true;
    k += 1;
    // "Isaiah chapter number fifty eight" (2026-11-25).
    if (tokens[k]?.text === "number" && num(tokens[k + 1]) !== undefined) k += 1;
  }

  // "Jude verse 3": single-chapter books can skip the chapter.
  if (singleChapter && !res.chapterKw && VERSE_KW.has(tokens[k]?.text ?? "") && num(tokens[k + 1]) !== undefined) {
    res.chapter = 1;
    res.verseKw = true;
    res.verses.push([num(tokens[k + 1])!, num(tokens[k + 1])!]);
    res.end = k + 2;
    return finishVerses(tokens, res, mode, bible, book);
  }

  const ch = num(tokens[k]);
  if (ch === undefined) return null;
  // "Proverbs thirty eight to nine" (Hope Nation, 2026-11-08): said in words,
  // "thirty eight" isn't a chapter Proverbs has, but chapter thirty verse
  // eight is. Not when a verse is named after it ("…thirty eight verse two").
  const spoken = tokens[k].end - tokens[k].start > String(ch).length;
  const next = tokens[k + 1]?.text ?? "";
  if (mode === "speech" && spoken && ch > 20 && ch < 100 && ch % 10 !== 0 && ch > bible.chapters(book) && ch - (ch % 10) <= bible.chapters(book) && next !== ":" && !VERSE_KW.has(next)) {
    res.chapter = ch - (ch % 10);
    res.verses.push([ch % 10, ch % 10]);
    res.adjacent = true;
    res.end = k + 1;
    return finishVerses(tokens, res, mode, bible, book);
  }
  // "Go home and read Genesis one, two, three", "Genesis one two three" (Hope Nation, 2026-12-31: put up
  // Genesis 1:23, then 1:2-3): three in a row from the chapter on are chapters. Psalm 123 is a chapter of its own.
  if (mode === "speech") {
    if (spoken && ch === 123 && !tokens[k].hundred && ch > bible.chapters(book) && !VERSE_KW.has(next) && next !== ":") {
      res.chapter = 1;
      res.end = k + 1;
      return validate(res, book, bible);
    }
    const step = (at: number) => {
      let j = at;
      while (tokens[j]?.text === "," || tokens[j]?.text === "and") j += 1;
      return j;
    };
    const b = step(k + 1);
    const c = step(b + 1);
    if (num(tokens[b]) === ch + 1 && num(tokens[c]) === ch + 2 && ch + 2 <= bible.chapters(book) && !tokens.slice(k, c + 1).some((t) => t.text === ":") && tokens[c + 1]?.text !== ":" && !VERSE_KW.has(tokens[c + 1]?.text ?? "")) {
      res.chapter = ch;
      res.end = c + 1;
      return validate(res, book, bible);
    }
  }
  res.chapter = ch;
  if (tokens[k].hundred) res.whole = true;
  k += 1;
  res.end = k;

  // Separator between chapter and verse.
  let j = k;
  let sawBridge = false;
  while (j < k + 4 && tokens[j] && num(tokens[j]) === undefined) {
    const w = tokens[j].text;
    if (w === ":") res.colon = true;
    else if (VERSE_KW.has(w)) res.verseKw = true;
    else if (BRIDGE.has(w)) sawBridge = true;
    else break;
    j += 1;
  }
  const v = num(tokens[j]);
  const bridgeOk =
    res.colon || res.verseKw ||
    // "Proverbs 3, 5 and 6": a bare comma means chapter then verse. After
    // the word "chapter" it doesn't: "Matthew chapter 5, 6 and 7" lists
    // chapters (the Sermon on the Mount), so only the chapter is read.
    (sawBridge && !res.chapterKw && j === k + 1 && (tokens[k].text === "," || tokens[k].text === "."));
  if (v !== undefined && !refStartsAt(tokens, j, mode, bible) && !(mode === "speech" && PAUSE_UNIT.has(tokens[j + 1]?.text ?? ""))) {
    if (j === k) {
      res.adjacent = true;
      res.verses.push([v, v]);
      res.end = j + 1;
    } else if (bridgeOk) {
      res.verses.push([v, v]);
      res.end = j + 1;
    }
  }

  if (res.verses.length === 0) {
    return fixSingleChapter(fixMergedDigits(res, book, bible), book, bible);
  }
  return finishVerses(tokens, res, mode, bible, book);
}

// After the first verse: ranges ("to 18", "-18") and lists ("and 6", ", 7").
function finishVerses(tokens: Token[], res: NumberParse, mode: Mode, bible: BibleShape, book: number): NumberParse | null {
  let k = res.end;
  // "from verse 27" (or "from 27"): the reading starts there and may not say where it ends.
  const from = res.verses.length === 1 && (tokens[k - 2]?.text === "from" || (VERSE_KW.has(tokens[k - 2]?.text ?? "") && tokens[k - 3]?.text === "from"));
  const toEnd = () => {
    if (res.chapter < 1 || res.chapter > bible.chapters(book)) return;
    const last = res.verses[res.verses.length - 1];
    last[1] = Math.max(last[1], bible.verses(book, res.chapter));
  };
  for (;;) {
    // "fifteen or so to twenty one"
    if (tokens[k]?.text === "or" && HEDGE.has(tokens[k + 1]?.text ?? "")) k += 2;
    const w = tokens[k]?.text ?? "";
    // Open-ended, read verse by verse to the chapter's end (Habitat, 2026-11-08:
    // "Luke six from verse twenty seven to… It's a long read" showed 6:27 only).
    // "Luke 6 from verse 27 downwards", "verse 27 to the end", "from verse 27 to" with nothing after.
    const open =
      (from && res.verses.length === 1 && res.verses[0][0] === res.verses[0][1] && (ONWARD.has(w) || STOP.has(w) || (RANGE_KW.has(w) && !THROUGH.has(w) && (tokens[k + 1] === undefined || STOP.has(tokens[k + 1].text))))) ||
      (RANGE_KW.has(w) && tokens[k + 1]?.text === "the" && tokens[k + 2]?.text === "end");
    if (open) {
      toEnd();
      if (!STOP.has(w)) res.end = w === "to" && tokens[k + 1]?.text === "the" ? k + 3 : k + 1;
      break;
    }
    const isRange = RANGE_KW.has(w);
    const isList = LIST_KW.has(w);
    if (!isRange && !isList) break;
    let j = k + 1;
    if (VERSE_KW.has(tokens[j]?.text ?? "")) j += 1;
    const n = num(tokens[j]);
    if (n === undefined || refStartsAt(tokens, j, mode, bible)) break;
    // "John 3:16, 4:2" is a new chapter, not a verse list. Stop here.
    if (tokens[j + 1]?.text === ":") break;
    const last = res.verses[res.verses.length - 1];
    if (isRange) {
      if (n <= last[1]) break;
      last[1] = n;
    } else if (n === last[1] + 1) {
      last[1] = n;
    } else if (n > last[1]) {
      res.verses.push([n, n]);
    } else {
      break;
    }
    k = j + 1;
    res.end = k;
  }
  return validate(fixMergedDigits(res, book, bible), book, bible);
}

// The transcriber may write "three sixteen" as "316". If the chapter does
// not exist, try splitting the digits into chapter and verse.
// Not one said with "hundred": "Psalm one hundred and ninety four" (RCCG LP70, 2026-12-06: Psalm 100,
// verse 4, misheard) isn't Psalm 19:4. Left as a chapter Psalms doesn't have, the words read next find it.
function fixMergedDigits(res: NumberParse, book: number, bible: BibleShape): NumberParse {
  if (res.whole || res.verses.length > 0 || res.chapter <= bible.chapters(book) || res.chapter < 100) return res;
  const s = String(res.chapter);
  for (let p = 1; p < s.length; p++) {
    if (s[p] === "0") continue;
    const c = Number(s.slice(0, p));
    const v = Number(s.slice(p));
    if (c >= 1 && c <= bible.chapters(book) && v >= 1 && v <= bible.verses(book, c)) {
      return { ...res, chapter: c, verses: [[v, v]], colon: true };
    }
  }
  return res;
}

// "Jude 3" means verse 3: Jude has one chapter.
function fixSingleChapter(res: NumberParse, book: number, bible: BibleShape): NumberParse | null {
  if (bible.chapters(book) === 1 && res.verses.length === 0 && !res.chapterKw && res.chapter > 1) {
    return validate({ ...res, verses: [[res.chapter, res.chapter]], chapter: 1 }, book, bible);
  }
  return validate(res, book, bible);
}

function validate(res: NumberParse, book: number, bible: BibleShape): NumberParse | null {
  if (res.chapter < 1 || res.chapter > bible.chapters(book)) return null;
  const max = bible.verses(book, res.chapter);
  const kept: [number, number][] = [];
  for (const [s, e] of res.verses) {
    if (s < 1 || s > max) {
      res.clamped = true;
      if (s > max) res.pastEnd ??= s;
      continue;
    }
    if (e > max) res.clamped = true;
    kept.push([s, Math.min(e, max)]);
  }
  // "Psalm one nineteen" for Psalm 119: the "verse" was really the rest of
  // the chapter number.
  if (kept.length === 0 && res.adjacent && res.verses.length === 1) {
    const joined = Number(`${res.chapter}${res.verses[0][0]}`);
    if (joined <= bible.chapters(book)) {
      return { ...res, chapter: joined, verses: [], adjacent: false, clamped: false, pastEnd: undefined };
    }
  }
  return { ...res, verses: kept };
}

function score(p: NumberParse, book: number, mode: Mode, followup: boolean): number {
  if (mode === "search") return 1;
  let c: number;
  if (p.verses.length === 0) c = 0.55;
  else if (p.colon || p.verseKw) c = 0.95;
  else c = 0.85;
  // "John two" could be anyone; "John three sixteen" (a real chapter and
  // verse) is a citation. "Numbers one two" is still just counting.
  const bare = !p.colon && !p.verseKw && !p.chapterKw;
  const numberRun = p.verses.length > 0 && !p.clamped && BOOKS[book].name !== "Numbers";
  if (BOOKS[book].commonWord && bare && !numberRun) c -= 0.15;
  if (p.clamped) c -= 0.2;
  if (followup) c -= 0.1;
  return Math.max(0.1, Math.round(c * 100) / 100);
}

function toDetections(
  p: NumberParse,
  book: number,
  tokens: Token[],
  startTok: number,
  conf: number,
  kind: Detection["kind"],
): Detection[] {
  const start = tokens[startTok].start;
  const end = tokens[p.end - 1].end;
  if (p.verses.length === 0) {
    return [{ ref: { book, chapter: p.chapter }, start, end, confidence: conf, kind }];
  }
  return p.verses.map(([s, e]) => ({
    ref: { book, chapter: p.chapter, verseStart: s, verseEnd: e },
    start,
    end,
    confidence: conf,
    kind,
  }));
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** "of chapter 3" / "in chapter 3" starting at token k: the chapter, and the index after it. */
function ofChapter(tokens: Token[], k: number): { chapter: number; end: number } | null {
  const w = tokens[k]?.text;
  if ((w !== "of" && w !== "in") || !CHAPTER_KW.has(tokens[k + 1]?.text ?? "")) return null;
  const chapter = num(tokens[k + 2]);
  return chapter === undefined ? null : { chapter, end: k + 3 };
}

/** How many tokens after a bare book name ("in the book of Romans we read in chapter 12") its chapter may still follow. */
const MENTION_REACH = 8;

// A preacher thinking aloud between the book and its numbers: "Genesis, I
// think twenty seven thirty eight", "Romans, um, eight twenty eight".
const FILLERS: string[][] = [["i", "think"], ["i", "believe"], ["is", "it"], ["let", "me", "see"], ["um"], ["uh"], ["er"], ["erm"], ["sorry"], [","], ["."]];
/** The index after any fillers starting at k (k itself when there are none). */
function afterFillers(tokens: Token[], k: number): number {
  for (let guard = 0; guard < 4; guard++) {
    const f = FILLERS.find((words) => words.every((w, j) => tokens[k + j]?.text === w));
    if (!f) break;
    k += f.length;
  }
  return k;
}

/**
 * "Numbers" said in the singular: "this number fourteen from verse two to
 * four" (Habitat, 1 November). Only with a verse word close after its
 * chapter, so "number fourteen" on its own stays an ordinary phrase.
 */
const NUMBERS_BOOK = BOOKS.findIndex((b) => b.name === "Numbers");
function numberSingular(tokens: Token[], i: number): { book: number; end: number } | null {
  if (tokens[i]?.text !== "number" || num(tokens[i + 1]) === undefined) return null;
  for (let k = i + 2; k <= i + 4; k++) if (VERSE_KW.has(tokens[k]?.text ?? "")) return { book: NUMBERS_BOOK, end: i + 1 };
  return null;
}

/**
 * A numbered book named without its number: "Circle Corinthians fourteen verse five" ("First" misheard: The
 * Habitat Church, 2026-12-27) went to verse 5 of the chapter before, John 6:5. The one that has the place named
 * (only 1 Corinthians has a chapter fourteen), or else the one in hand or named lately; `sure` false when it's
 * still a guess: a card. Names that are also people's need "chapter" or "verse" said.
 */
const UNNUMBERED: Record<string, number[]> = {};
for (const [i, b] of BOOKS.entries()) if (b.ordinal && !b.deutero) (UNNUMBERED[b.name.replace(/^\d\s+/, "").toLowerCase()] ??= []).push(i);
/** Read as the gospel on their own. */
delete UNNUMBERED.john;
const ONLY_BOOKS = new Set(["corinthians", "thessalonians", "chronicles"]);
const UNNUMBERED_CONFIDENCE = 0.7;
function unnumberedBook(tokens: Token[], i: number, bible: BibleShape, ctx: ParseContext): { book: number; p: NumberParse; sure: boolean } | null {
  const name = tokens[i].text;
  const books = Object.hasOwn(UNNUMBERED, name) ? UNNUMBERED[name] : null;
  // ("Second and first Corinthians", "two Corinthians": its number was said.)
  if (!books || [tokens[i - 1], tokens[i - 2]].some((t) => t && (ORDINAL_WORDS[t.text] || num(t) !== undefined))) return null;
  const fits = books.flatMap((book) => {
    const p = parseNumbers(tokens, i + 1, book, "speech", bible);
    if (!p || p.pastEnd !== undefined || p.clamped) return [];
    if (!ONLY_BOOKS.has(name) && !p.chapterKw && !p.verseKw) return [];
    return [{ book, p }];
  });
  if (!fits.length) return null;
  if (fits.length === 1) return { ...fits[0], sure: true };
  const lately = [ctx.book, ...(ctx.recent ?? []).map(([b]) => b)].find((b) => fits.some((f) => f.book === b));
  return { ...(fits.find((f) => f.book === lately) ?? fits[0]), sure: lately !== undefined };
}

/**
 * Numbers at `i` said against others with "not": "two fourteen, not two
 * fifteen", "fourteen not fifteen" (the "not" after them), or "not two
 * fifteen, two fourteen" (the "not" before the others). `two`: a chapter
 * and verse; `end`: past everything said, the numbers after "not" included.
 */
function correctedNumbers(tokens: Token[], i: number): { two: boolean; end: number } | null {
  if (num(tokens[i]) === undefined || tokens[i - 1]?.text === "not") return null;
  const two = num(tokens[i + 1]) !== undefined;
  let k = two ? i + 2 : i + 1;
  if (tokens[k]?.text === ",") k += 1;
  if (tokens[k]?.text === "not" && num(tokens[k + 1]) !== undefined) {
    let end = k + 2;
    while (end < k + 3 && num(tokens[end]) !== undefined) end += 1;
    return { two, end };
  }
  // "not two fifteen, two fourteen"
  let j = i - 1;
  if (tokens[j]?.text === ",") j -= 1;
  let n = 0;
  while (n < 2 && num(tokens[j]) !== undefined) {
    j -= 1;
    n += 1;
  }
  return n > 0 && tokens[j]?.text === "not" ? { two, end: two ? i + 2 : i + 1 } : null;
}

// The chapter (and verse) said after a book name, read without checking
// them against the Bible: "chapter four verse seven" -> 4, 7.
function saidNumbers(tokens: Token[], k: number): { chapter: number; verse?: number; end: number } | null {
  if (CHAPTER_KW.has(tokens[k]?.text ?? "")) k += 1;
  const chapter = num(tokens[k]);
  if (chapter === undefined) return null;
  let j = k + 1;
  while (j < k + 4 && tokens[j] && num(tokens[j]) === undefined && (tokens[j].text === ":" || VERSE_KW.has(tokens[j].text) || BRIDGE.has(tokens[j].text))) j += 1;
  const verse = j > k + 1 ? num(tokens[j]) : undefined;
  return { chapter, verse, end: verse === undefined ? k + 1 : j + 1 };
}

// ---------------------------------------------------------------------------
// Public API

/**
 * Finds every reference in `text`. `ctx` carries the book and chapter from
 * earlier text so follow-ups resolve; the returned context is what the next
 * call should receive once this text is final.
 */
export function detect(
  text: string,
  bible: BibleShape,
  ctx: ParseContext = {},
  mode: Mode = "speech",
): { detections: Detection[]; context: ParseContext; missing: Missing[] } {
  let tokens = possessiveBooks(tokenize(text));
  // "Verse sixteen of the third chapter of John", "the twenty third Psalm": put in the order read here.
  if (mode === "speech") tokens = inOrder(tokens, ctx, bible, (t, i) => matchBook(t, i, mode, bible));
  // "Exodus chapter two base five" (Grace Assembly, 2026-11-08): "verse"
  // misheard, right after "chapter" and its number.
  if (mode === "speech") {
    for (let k = 2; k < tokens.length; k++) {
      if (MISHEARD_VERSE.has(tokens[k].text) && num(tokens[k - 1]) !== undefined && CHAPTER_KW.has(tokens[k - 2].text) && num(tokens[k + 1]) !== undefined) tokens[k] = { ...tokens[k], text: "verse" };
      else if (saidIsForVerse(tokens, k, bible)) tokens[k] = { ...tokens[k], text: "verse" };
    }
    // "Verse nine to, I mean, twelve" (The Habitat Church, 2026-11-11): the end of the range, not a
    // correction of nine (it put up verse 12, then 13). The filler between "to" and the number goes.
    for (let k = 0; k < tokens.length; k++) {
      if (!RANGE_FILLER_BEFORE.has(tokens[k].text)) continue;
      let j = k + 1;
      while (tokens[j]?.punct) j++;
      if (tokens[j]?.text !== "i" || tokens[j + 1]?.text !== "mean") continue;
      let n = j + 2;
      while (tokens[n]?.punct) n++;
      if (num(tokens[n]) !== undefined) tokens.splice(k + 1, n - k - 1);
    }
  }
  const out: Detection[] = [];
  const missing: Missing[] = [];
  let book = ctx.book;
  let chapter = ctx.chapter;
  let bare: { book: number; end: number } | null = null;
  // A book the last text ended on, still waiting for its chapter.
  let pending = ctx.pendingBook;
  // It's the book in hand now, its chapter not yet said: "First
  // Thessalonians," then "verse sixteen to eighteen" isn't the chapter
  // before's verses 16 to 18 (it read as John 3:16-18), and "Five verse
  // sixteen" next is its chapter 5.
  // Only when this line carries on with the reference ("verse…", "chapter…",
  // a number), so a book's name said in passing ("my job was", Job) never
  // takes over the passage being read.
  const startsReference = (() => {
    let k = 0;
    while (tokens[k] && (tokens[k].punct || ECHO_WORDS.has(tokens[k].text))) k += 1;
    const t = tokens[k];
    return !!t && (VERSE_KW.has(t.text) || CHAPTER_KW.has(t.text) || num(t) !== undefined);
  })();
  if (mode === "speech" && pending !== undefined && pending !== book && startsReference) {
    book = pending;
    chapter = undefined;
  }

  // "Lamentations three verse twenty." | "Two says that the steadfast love…" (New Heritage, 2026-12-25):
  // the rest of the number after a pause, 3:22. Only with "says", so "Two things…" isn't a verse.
  const rest = mode === "speech" && ctx.fresh !== false && ctx.verse !== undefined && ctx.verse >= 20 && ctx.verse % 10 === 0 && book !== undefined && chapter !== undefined ? REST_OF_NUMBER.exec(text) : null;
  if (rest) {
    const v = ctx.verse! + REST_UNITS.indexOf(rest[1].toLowerCase()) + 1;
    if (v <= bible.verses(book!, chapter!)) out.push({ ref: { book: book!, chapter: chapter!, verseStart: v, verseEnd: v }, start: rest.index, end: rest.index + rest[1].length, confidence: CORRECTION_CONFIDENCE - 0.05, kind: "followup", correction: true });
  }

  for (let i = 0; i < tokens.length; ) {
    // 1. Book name followed by numbers, maybe with a filler between ("Genesis,
    // I think, twenty seven thirty eight").
    const m = matchBook(tokens, i, mode, bible) ?? (mode === "speech" ? numberSingular(tokens, i) : null);
    if (m) {
      let p =
        parseNumbers(tokens, m.end, m.book, mode, bible) ??
        (mode === "speech" && afterFillers(tokens, m.end) > m.end ? parseNumbers(tokens, afterFillers(tokens, m.end), m.book, mode, bible) : null);
      // "Psalm sixty seven, Psalm six seven" (Habitat, 2026-10-30): the chapter
      // just named, said again digit by digit. It's Psalm 67 still, not 6:7.
      if (
        p && mode === "speech" && m.book === book && chapter !== undefined && p.adjacent && !p.colon && !p.verseKw &&
        p.verses.length === 1 && p.verses[0][0] === p.verses[0][1] && Number(`${p.chapter}${p.verses[0][0]}`) === chapter
      ) {
        p = { ...p, chapter, verses: [], adjacent: false };
      }
      if (p) {
        out.push(...toDetections(p, m.book, tokens, i, score(p, m.book, mode, false), "explicit"));
        // "John 3:40": the chapter is there, the verse isn't.
        if (p.verses.length === 0 && p.pastEnd !== undefined) {
          missing.push({
            book: m.book, chapter: p.chapter, verse: p.pastEnd,
            start: tokens[i].start, end: tokens[p.end - 1].end,
            note: `${BOOKS[m.book].name} ${p.chapter} has ${plural(bible.verses(m.book, p.chapter), "verse")}.`,
          });
        }
        book = m.book;
        chapter = p.chapter;
        bare = null;
        pending = undefined;
        i = p.end;
        continue;
      }
      if (mode === "search") {
        out.push({ ref: { book: m.book, chapter: 1 }, start: tokens[i].start, end: tokens[m.end - 1].end, confidence: 1, kind: "explicit" });
        return { detections: out, context: { book: m.book, chapter: 1, recent: remember(ctx.recent, m.book, 1) }, missing };
      }
      // Named with numbers that don't exist in it ("2 Peter chapter 4": it has
      // three). Those numbers are this book's, so they must not fall through
      // to the book before it as a follow-up; nothing shows instead.
      const next = tokens[m.end]?.text;
      if (next !== undefined && (CHAPTER_KW.has(next) || num(tokens[m.end]) !== undefined)) {
        book = m.book;
        chapter = undefined;
        const said = saidNumbers(tokens, m.end);
        if (said && said.chapter > bible.chapters(m.book)) {
          missing.push({
            book: m.book, chapter: said.chapter, verse: said.verse,
            start: tokens[i].start, end: tokens[said.end - 1].end,
            note: `${BOOKS[m.book].name} has ${plural(bible.chapters(m.book), "chapter")}.`,
          });
        }
      }
      bare = { book: m.book, end: m.end };
      i = m.end;
      continue;
    }

    const un = mode === "speech" ? unnumberedBook(tokens, i, bible, { ...ctx, book }) : null;
    if (un) {
      const sure = score(un.p, un.book, mode, false);
      out.push(...toDetections(un.p, un.book, tokens, i, un.sure ? sure : Math.min(sure, UNNUMBERED_CONFIDENCE), "explicit"));
      book = un.book;
      chapter = un.p.chapter;
      bare = null;
      pending = undefined;
      i = un.p.end;
      continue;
    }

    // 2. The previous text ended on a book name: "...turn to Romans" then "8:28".
    if (pending !== undefined && i < 3 && out.length === 0 && mode === "speech") {
      const p = parseNumbers(tokens, i, pending, mode, bible);
      if (p && (p.verses.length > 0 || p.chapterKw)) {
        out.push(...toDetections(p, pending, tokens, i, score(p, pending, mode, true), "explicit"));
        book = pending;
        chapter = p.chapter;
        pending = undefined;
        i = p.end;
        continue;
      }
    }

    const w = tokens[i].text;

    // Numbers after "not" are the ones the preacher is putting right ("two
    // fourteen, not two fifteen"): never a reference of their own (4d).
    if (mode === "speech" && tokens[i - 1]?.text === "not" && num(tokens[i]) !== undefined) {
      while (num(tokens[i]) !== undefined) i += 1;
      continue;
    }

    // 3. "chapter 4 verse 2": in a book just named without its numbers ("in
    // the book of Romans we read in chapter 12 verse 2", or "turn to Romans"
    // at the end of the last text), else the current book.
    const mentioned = bare && i - bare.end <= MENTION_REACH ? bare.book : pending;
    const owner = mentioned ?? book;
    if (CHAPTER_KW.has(w) && owner !== undefined) {
      const p = parseNumbers(tokens, i, owner, mode, bible);
      if (p) {
        // Named and then cited: as clear as "Romans chapter 12 verse 2" said in one breath.
        const named = mentioned !== undefined;
        out.push(...toDetections(p, owner, tokens, i, score(p, owner, mode, !named) - (p.verses.length ? 0 : 0.1), named ? "explicit" : "followup"));
        book = owner;
        chapter = p.chapter;
        bare = null;
        pending = undefined;
        i = p.end;
        continue;
      }
    }

    // 4. "verse 17", "verses 20 to 22" in the current chapter; "verse 5 of
    // chapter 3" names its chapter after the verse.
    // "and verse I think, is it five, five twenty?" (Habitat, 2026-11-08):
    // the hesitation and the chapter said again skipped, verse 20.
    let vAt = i + 1;
    if (mode === "speech" && VERSE_KW.has(w) && w !== "v" && book !== undefined) {
      let j = i + 1;
      while (j < i + 7 && tokens[j] && (HESITATION.has(tokens[j].text) || tokens[j].text === ",")) j += 1;
      const hesitated = j > i + 1;
      while (chapter !== undefined && num(tokens[j]) === chapter && num(tokens[j + 1]) !== undefined && (hesitated || num(tokens[j + 1]) === chapter)) j += 1;
      if (num(tokens[j]) !== undefined && (hesitated || j > i + 1)) vAt = j;
    }
    // "Verse ten. Number ten." (New Heritage, 2026-12-31): his tenth point, not verse ten (3 John 1:10 went up).
    if (mode === "speech" && VERSE_KW.has(w) && num(tokens[i + 1]) !== undefined) {
      let n = i + 2;
      while (tokens[n]?.punct) n += 1;
      if (tokens[n]?.text === "number" && num(tokens[n + 1]) === num(tokens[i + 1])) {
        i = n + 2;
        continue;
      }
    }
    if (VERSE_KW.has(w) && w !== "v" && book !== undefined && num(tokens[vAt]) !== undefined) {
      const v = num(tokens[vAt])!;
      const seed: NumberParse = {
        chapter: chapter ?? 1, verses: [[v, v]], end: vAt + 1,
        colon: false, verseKw: true, chapterKw: false, adjacent: false, clamped: false,
      };
      let p = finishVerses(tokens, seed, mode, bible, book);
      const of = p ? ofChapter(tokens, p.end) : null;
      if (of) {
        p = finishVerses(tokens, { ...seed, chapter: of.chapter }, mode, bible, book);
        if (p) p.end = of.end;
      }
      if (p && p.verses.length > 0 && (chapter !== undefined || of)) {
        out.push(...toDetections(p, book, tokens, i, score(p, book, mode, true), "followup"));
        chapter = p.chapter;
        i = p.end;
        continue;
      }
    }

    // 4e. "Five verse sixteen to eighteen" at the start of a line, with a book
    // in hand but no chapter said with it: chapter 5, verses 16 to 18 (it read
    // as nothing after "First Thessalonians," on a line of its own).
    // (Only with no chapter in hand: one being read stays, "two three verse seven" isn't its chapter 3.)
    if (mode === "speech" && book !== undefined && chapter === undefined && i < 3 && out.length === 0 && num(tokens[i]) !== undefined && VERSE_KW.has(tokens[i + 1]?.text ?? "") && num(tokens[i + 2]) !== undefined) {
      const p = parseNumbers(tokens, i, book, mode, bible);
      if (p && p.verses.length > 0) {
        out.push(...toDetections(p, book, tokens, i, score(p, book, mode, true), "followup"));
        chapter = p.chapter;
        i = p.end;
        continue;
      }
    }

    // 4f. "Let's get back to the scripture there in Isaiah that we saw fifty-one
    // verse seven", "Isaiah 51 or 50 verse 7" (Pst Poju Oyemade, 2026-11-22):
    // a number and then "verse" and its number, mid-line, is a chapter and its
    // verse, in the book just named or the one in hand. It read as verse 7 of
    // the chapter last on screen (Isaiah 31:7, sure enough to go up). Not
    // after another number ("two three verse seven" is 2:3 and then verse 7),
    // and not "verses", which is a count as often ("two verses"). Not right
    // after a book's name either: the numbers are that book's, even when it
    // couldn't be placed ("Nehemiah, Timothy six verse twelve. First" was
    // First Timothy 6:12, not Nehemiah 6:12: Sons of God is Zion, 2026-11-15).
    if (
      mode === "speech" &&
      owner !== undefined &&
      num(tokens[i]) !== undefined &&
      num(tokens[i - 1]) === undefined &&
      !BOOK_NAME_WORDS.has(tokens[i - 1]?.text ?? "") &&
      tokens[i + 1]?.text === "verse" &&
      num(tokens[i + 2]) !== undefined &&
      num(tokens[i])! >= 1 &&
      num(tokens[i])! <= bible.chapters(owner)
    ) {
      const p = parseNumbers(tokens, i, owner, mode, bible);
      if (p && p.verses.length > 0) {
        const named = mentioned !== undefined;
        out.push(...toDetections(p, owner, tokens, i, score(p, owner, mode, !named), named ? "explicit" : "followup"));
        book = owner;
        chapter = p.chapter;
        bare = null;
        pending = undefined;
        i = p.end;
        continue;
      }
    }

    // 4d. The preacher putting the verse right: "we are reading two fourteen,
    // not two fifteen" (New Heritage, 2026-11-18, where it read as 2:2 and
    // 2:15 stayed up), "fourteen, not fifteen", "not two fifteen, two
    // fourteen". The numbers that aren't after "not" are the ones meant: two
    // are a chapter and verse in the book in hand, one a verse in the chapter.
    if (mode === "speech" && book !== undefined) {
      const at = READ_KW.has(w) ? (tokens[i + 1]?.text === "from" ? i + 2 : i + 1) : i;
      const pair = correctedNumbers(tokens, at);
      if (pair && (pair.two || chapter !== undefined)) {
        const p = pair.two
          ? parseNumbers(tokens, at, book, mode, bible)
          : num(tokens[at])! <= bible.verses(book, chapter!)
            ? finishVerses(tokens, { chapter: chapter!, verses: [[num(tokens[at])!, num(tokens[at])!]], end: at + 1, colon: false, verseKw: true, chapterKw: false, adjacent: false, clamped: false }, mode, bible, book)
            : null;
        if (p && p.verses.length > 0) {
          out.push(...toDetections(p, book, tokens, at, CORRECTION_CONFIDENCE - 0.05, "followup").map((d) => ({ ...d, correction: true })));
          chapter = p.chapter;
          i = Math.max(p.end, pair.end);
          continue;
        }
      }
    }

    // 4b. "Can we read twenty three together?", "let's read from fourteen":
    // a number after "read", with a chapter in hand, is one of its verses.
    // Not as sure as "verse 23" (a card, not Auto): "read" also opens
    // "read 1 Corinthians 13", which is a book's, so a number that starts a
    // book name is left to it.
    if (READ_KW.has(w) && mode === "speech" && book !== undefined && chapter !== undefined) {
      const j = tokens[i + 1]?.text === "from" ? i + 2 : i + 1;
      const v = num(tokens[j]);
      // "read four scriptures for you" (Hope Nation): a count, not verse four.
      const counting = COUNTED.has(tokens[j + 1]?.text ?? "");
      if (v !== undefined && v >= 1 && v <= bible.verses(book, chapter) && !matchBook(tokens, j, mode, bible) && !counting) {
        const seed: NumberParse = {
          chapter, verses: [[v, v]], end: j + 1,
          colon: false, verseKw: true, chapterKw: false, adjacent: false, clamped: false,
        };
        const p = finishVerses(tokens, seed, mode, bible, book);
        if (p && p.verses.length > 0) {
          out.push(...toDetections(p, book, tokens, i, READ_CONFIDENCE, "followup"));
          i = p.end;
          continue;
        }
      }
    }

    // 4c. A number said to correct the verse just given: "Revelation
    // chapter three verse two? Oh, eighteen rather." (CLC Maryland,
    // 2026-11-15), "sorry, eighteen", "no, four two". Its verse in the
    // chapter in hand; two numbers are a chapter and verse in the book.
    if (mode === "speech" && book !== undefined && chapter !== undefined && (out.length > 0 || ctx.fresh !== false) && num(tokens[i]) !== undefined) {
      const two = num(tokens[i + 1]) !== undefined;
      const next = tokens[two ? i + 2 : i + 1];
      // "eighteen rather", not "one rather than the other".
      const after = (next?.text === "rather" && tokens[(two ? i + 2 : i + 1) + 1]?.text !== "than") || (next?.text === "i" && tokens[(two ? i + 2 : i + 1) + 1]?.text === "mean");
      const prev = (k: number) => tokens[i - k]?.text ?? "";
      // "sorry, eighteen." standing alone, not "sorry, one more thing".
      const alone = !next || next.punct || VERSE_KW.has(next.text);
      // "no" only with its pause ("No, eighteen"): "no one" is nobody.
      const before = ((CORRECTING_WORDS.has(prev(1)) && prev(1) !== "no") || (prev(1) === "," && CORRECTING_WORDS.has(prev(2)))) && alone;
      // "Sorry, three verse sixteen", "sorry, one one nine verse one zero three": the number is the
      // chapter and the verse follows (it read as verse 3 too, a stray card beside 3:16).
      const chapterThenVerse = !two && !!next && VERSE_KW.has(next.text) && num(tokens[i + 2]) !== undefined;
      if (after || before) {
        const n = num(tokens[i])!;
        // The verse being corrected: the last one heard in this chapter.
        const last = [...out].reverse().find((d) => d.ref.book === book && d.ref.chapter === chapter);
        const verse = last ? last.ref.verseStart : ctx.book === book && ctx.chapter === chapter ? ctx.verse : undefined;
        // "Give me Isaiah eight verse two… Sorry, seven" (Hope Nation, 2026-12-20): a number
        // next to the chapter and far from the verse corrects the chapter (Isaiah 7:2), not the
        // verse (8:7, which went up, then "verse ten" as 8:10). Not sure enough to go up alone.
        const chapterFix = !two && !chapterThenVerse && verse !== undefined && Math.abs(n - chapter) === 1 && Math.abs(n - verse) > 1 && n <= bible.chapters(book) && verse <= bible.verses(book, n);
        const p = chapterFix
          ? finishVerses(tokens, { chapter: n, verses: [[verse!, verse!]], end: i + 1, colon: false, verseKw: true, chapterKw: true, adjacent: false, clamped: false }, mode, bible, book)
          : two || chapterThenVerse
          ? parseNumbers(tokens, i, book, mode, bible)
          : n <= bible.verses(book, chapter)
            ? finishVerses(tokens, { chapter, verses: [[n, n]], end: i + 1, colon: false, verseKw: true, chapterKw: false, adjacent: false, clamped: false }, mode, bible, book)
            : null;
        if (p && p.verses.length > 0) {
          out.push(...toDetections(p, book, tokens, i, chapterFix ? CHAPTER_FIX_CONFIDENCE : CORRECTION_CONFIDENCE - 0.05, "followup").map((d) => ({ ...d, correction: true })));
          chapter = p.chapter;
          i = p.end;
          continue;
        }
      }
    }

    i += 1;
  }

  // 5. The preacher correcting themselves: "Luke fourteen one… Matthew, I beg
  // your pardon, Matthew, eighteen one to four" (Habitat, 2026-11-15, where
  // Luke 14:1 stayed up). The book named beside the correction, with its
  // numbers, replaces the one just given.
  if (mode === "speech") {
    const prior = out.length ? out[out.length - 1].ref.book : ctx.book;
    const fix = selfCorrection(tokens, bible, prior);
    if (fix && !out.some((d) => d.start >= tokens[fix.start].start)) {
      out.push(...toDetections(fix.p, fix.book, tokens, fix.start, CORRECTION_CONFIDENCE, "explicit").map((d) => ({ ...d, correction: true })));
      book = fix.book;
      chapter = fix.p.chapter;
    }
  }

  // Said as a correction: "sorry", "I mean", "I beg your pardon" just
  // before it, or "rather" just after ("eighteen rather").
  if (mode === "speech") for (const d of out) if (!d.correction && saidAsCorrection(text, d)) d.correction = true;

  // A book named in the last couple of tokens is probably waiting for its
  // chapter, which will arrive in the next piece of transcript.
  // Followed only by its own name said again, or an "Amen" ("Second Chronicles. Chronicles.",
  // Harvesting Faith, 2026-11-22, then "Chapter twenty verse twenty two" in the next line): still waiting.
  const echo = bare && tokens.slice(bare.end).every((t) => t.punct || ECHO_WORDS.has(t.text) || bookWords(bare!.book).has(t.text));
  const pendingBook = bare && (bare.end >= tokens.length - 1 || echo) ? bare.book : undefined;
  const lastHere = [...out].reverse().find((d) => d.ref.book === book && d.ref.chapter === chapter);
  const verse = lastHere ? lastHere.ref.verseStart : out.length === 0 && book === ctx.book && chapter === ctx.chapter ? ctx.verse : undefined;
  return { detections: out, context: { book, chapter, ...(verse !== undefined && { verse }), pendingBook, recent: remember(ctx.recent, book, chapter) }, missing };
}

const REST_UNITS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const REST_OF_NUMBER = new RegExp(`^(${REST_UNITS.join("|")})\\s+(?:says?|said|reads|tells\\s+us)\\b`, "i");

/** Said after a book's name while the chapter is coming: not the chapter, nor another book. */
const ECHO_WORDS = new Set(["amen", "yes", "okay", "ok", "please", "the", "book", "of", "and", "oh"]);
/** The words of a book's name ("chronicles" of 2 Chronicles), for its name said again. */
/** The last word of every book's name, as said ("timothy", "kings", "john"): a number after one is that book's. */
const BOOK_NAME_WORDS = new Set(BOOKS.flatMap((b) => [b.name, ...b.spoken].map((n) => n.toLowerCase().split(/\s+/).pop()!)));

const bookWords = (book: number) => new Set(BOOKS[book].name.toLowerCase().split(/\s+/).filter((w) => !/^\d+$/.test(w)));

/**
 * A correction word a few words before a reference ("Okay. Sorry. Hebrews
 * eleven thirteen", "no, verse eighteen") or "rather" straight after it
 * ("Oh, eighteen rather"). "No" only as its own word ("No, John 3:17"), not
 * "no man cometh".
 */
const CORRECTION_BEFORE = /\b(?:sorry|i mean|(?:i\s+)?beg your pardon|pardon me|correction|my bad|i'?m sorry|no[,.!]|(?:make|change) (?:it|that)(?: to)?)[\s,.!?…-]*(?:(?:it'?s|it is|that'?s|not that|let'?s say|make (?:it|that)|the book of|in|oh|okay|ok)[\s,.!?…-]+){0,3}$/i;
const CORRECTION_AFTER = /^[\s,.!?…-]*(?:rather|i mean)\b/i;

function saidAsCorrection(text: string, d: Detection): boolean {
  return CORRECTION_BEFORE.test(text.slice(Math.max(0, d.start - 60), d.start)) || CORRECTION_AFTER.test(text.slice(d.end, d.end + 20));
}

/** Range words a filler ("I mean") may follow before the range's end. */
const RANGE_FILLER_BEFORE = new Set(["to", "through", "thru", "till", "until"]);

/** "Verse" misheard after "chapter two": "base five". */
const MISHEARD_VERSE = new Set(["base", "bass", "vase"]);

/**
 * "Exodus chapter five is seven." (Prepared Church, 2026-12-31), "Matthew five is ten." (The Habitat
 * Church): "verse" misheard as "is" or "was", every time said again as "verse" straight after. Only
 * right after a book and its chapter, or "chapter" and its number, and only when the number ends the
 * sentence or starts a range: "Matthew five is forty eight verses", "John three is one of…" aren't.
 */
const IS_FOR_VERSE = new Set(["is", "was"]);
function saidIsForVerse(tokens: Token[], k: number, bible: BibleShape): boolean {
  if (!IS_FOR_VERSE.has(tokens[k].text) || num(tokens[k - 1]) === undefined || num(tokens[k + 1]) === undefined) return false;
  const after = tokens[k + 2]?.text ?? "";
  if (!STOP.has(after) && !(RANGE_KW.has(after) && num(tokens[k + 3]) !== undefined)) return false;
  if (CHAPTER_KW.has(tokens[k - 2].text)) return true;
  for (let b = k - 2; b >= Math.max(0, k - 6); b--) {
    const m = matchBook(tokens, b, "speech", bible);
    // Not the book of Numbers: "numbers one is two" is counting.
    if (m && m.end === k - 1) return m.book !== NUMBERS_BOOK;
  }
  return false;
}

/** The books said as "Mark's gospel", "Paul's letter"-style: a gospel, and the letters by their writer's name. */
const POSSESSIVE_BOOKS = new Set(["matthew", "mark", "luke", "john", "james", "jude", "peter"]);
const POSSESSIVE_NOUNS = new Set(["gospel", "letter", "epistle", "book", "account"]);
/**
 * "Mark's gospel chapter three verse nine" (Peter Alabi, 2026-11): "mark's"
 * isn't a book's name, so the chapter went to the book before (1 Timothy
 * 3:9). The book's name and its noun become the book's name, as "the gospel
 * of Mark" already is.
 */
function possessiveBooks(tokens: Token[]): Token[] {
  const out: Token[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const name = t.text.endsWith("'s") ? t.text.slice(0, -2) : null;
    if (name && POSSESSIVE_BOOKS.has(name) && POSSESSIVE_NOUNS.has(tokens[i + 1]?.text ?? "")) {
      out.push({ ...t, text: name, end: tokens[i + 1].end });
      i += 1;
    } else out.push(t);
  }
  return out;
}
/** Said between "verse" and its number while the preacher checks. */
const HESITATION = new Set(["i", "think", "is", "it", "um", "uh", "er", "eh", "erm", "hmm", "like", "let", "let's", "me", "see", "okay", "ok", "oh", "guess", "believe", "say", "was", "if", "i'm", "not", "mistaken", "correct", "am", "right"]);
/** Just before a number that corrects the verse: "sorry, eighteen", "no, eighteen". */
const CORRECTING_WORDS = new Set(["sorry", "no", "mean", "pardon", "correction"]);

/** What a preacher says when they've given the wrong book. */
const CORRECTIONS: string[][] = [["beg", "your", "pardon"], ["pardon", "me"], ["i", "mean"], ["sorry"], ["correction"], ["rather"]];
/** As sure as a reference said in full: it goes up in Auto. */
const CORRECTION_CONFIDENCE = 0.9;
/** "Sorry, seven" read as the chapter (see 4c): a card, the operator's call. */
const CHAPTER_FIX_CONFIDENCE = 0.75;

/**
 * A correction ("I beg your pardon", "sorry", "I mean") with a different
 * book named beside it and that book's numbers after: the reference meant.
 * A book said without its number takes the one being corrected's: "first
 * Chronicles fifteen ten. I mean Corinthians, I beg your pardon, fifteen
 * ten" is 1 Corinthians 15:10.
 */
function selfCorrection(tokens: Token[], bible: BibleShape, prior: number | undefined): { book: number; p: NumberParse; start: number } | null {
  if (prior === undefined) return null;
  let at = -1;
  let len = 0;
  for (let i = tokens.length - 1; i >= 0 && at < 0; i--) {
    const c = CORRECTIONS.find((words) => words.every((w, k) => tokens[i + k]?.text === w));
    if (c) {
      at = i;
      len = c.length;
    }
  }
  if (at < 0) return null;
  const ordinal = BOOKS[prior].ordinal;
  for (let j = Math.max(0, at - 6); j <= Math.min(tokens.length - 1, at + len + 5); j++) {
    if (j >= at && j < at + len) continue;
    const m = matchBook(tokens, j, "speech", bible) ?? (ordinal ? aliasAt(tokens, j, "speech", bible, ordinal) : null);
    if (!m || m.book === prior) continue;
    // Its numbers come after the book and the correction, a few words on at most.
    const from = Math.max(m.end, at + len);
    for (let k = from; k <= from + 6 && k < tokens.length; k++) {
      if (num(tokens[k]) === undefined) continue;
      const p = parseNumbers(tokens, k, m.book, "speech", bible);
      if (p && p.verses.length > 0) return { book: m.book, p, start: j };
      break;
    }
  }
  return null;
}

/** Parses what the operator types in the search box: "Jn 3 16", "1 cor 13:4-7", "ps 23". */
export function parseSearch(query: string, bible: BibleShape, ctx: ParseContext = {}): VerseRef | null {
  const { detections } = detect(query, bible, ctx, "search");
  if (detections.length === 0) return null;
  const first = detections[0];
  // Lists like "Prov 3:5, 6" come back as one detection per run; for a
  // search we want the whole span from first to last verse.
  const sameChapter = detections.filter((d) => d.ref.book === first.ref.book && d.ref.chapter === first.ref.chapter);
  const last = sameChapter[sameChapter.length - 1];
  return { ...first.ref, verseEnd: last.ref.verseEnd ?? first.ref.verseEnd };
}

export function refKey(r: VerseRef): string {
  return `${r.book}.${r.chapter}.${r.verseStart ?? 0}.${r.verseEnd ?? 0}`;
}

export function formatRef(r: VerseRef): string {
  const b = BOOKS[r.book];
  // "Psalm 23", but "Psalms" is the book.
  const name = r.book === 18 ? "Psalm" : b.name;
  if (r.verseStart === undefined) return `${name} ${r.chapter}`;
  if (r.verseEnd === undefined || r.verseEnd === r.verseStart) return `${name} ${r.chapter}:${r.verseStart}`;
  return `${name} ${r.chapter}:${r.verseStart}-${r.verseEnd}`;
}

// Words a reference can continue after: a number (the verse may follow the
// chapter: "Isaiah forty two" | "nine"), "chapter", "verse", "and", "to"...
/**
 * A book's name, a reference's start, ending a stretch: "Turn with me to Psalm" | "one twenty one verse one" was
 * Psalm 21:1, and "…to Psalm" | "twenty three" nothing, read apart (the stress test, 2026-12-19). Carried over,
 * they're read as one. Not the books that are also everyday words ("mark", "acts", "job"): those wait for a number.
 */
const CARRY_BOOKS = new Set(BOOKS.filter((b) => !b.commonWord && !b.deutero).flatMap((b) => b.spoken));
const OPEN_ENDING =
  /^(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fourty|fifty|sixty|seventy|eighty|ninety|hundred|chapter|chapters|verse|verses|and|to|through|colon|first|second|third|\d+)$/;

/**
 * The transcriber cuts a stretch of speech at a pause, sometimes mid-number:
 * "…in Psalm ninety" | "one, our psalm of protection". When a stretch ends
 * like that, its last words, to be read again with the next stretch so the
 * reference comes out whole (Psalm 91, not Psalm 90). Null when it ended
 * cleanly, at a full stop or on a word that can't continue a reference.
 */
export function unfinishedTail(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed || /[.!?]$/.test(trimmed)) return null;
  const words = trimmed.split(/\s+/);
  // Past a filler at the end: "…to Psalm uh" | "twenty three".
  const said = words.map((w) => w.toLowerCase().replace(/[^a-z0-9]/g, "")).filter((w) => w && !/^(?:uh|um|ehm|er|ah)$/.test(w));
  const last = said[said.length - 1] ?? "";
  if (OPEN_ENDING.test(last)) return words.slice(-8).join(" ");
  // A book said again right after its reference isn't a new one: "Luke chapter
  // seventeen. With Luke" | "four." (Harvesting, 2026-12-02) stays Luke 17.
  return CARRY_BOOKS.has(last) && !said.slice(-9, -1).includes(last) ? words.slice(-8).join(" ") : null;
}

/**
 * Detects in `text` read after `carry` (the previous stretch's unfinished
 * tail). Offsets are moved back into `text`; references wholly inside the
 * carried words were already reported with the previous stretch.
 */
export function detectWithCarry(text: string, shape: BibleShape, ctx: ParseContext, carry: string | null): { detections: Detection[]; context: ParseContext; missing: Missing[] } {
  if (!carry) return detect(text, shape, ctx);
  const shift = carry.length + 1;
  const res = detect(`${carry} ${text}`, shape, ctx);
  const move = <T extends { start: number; end: number }>(list: T[]) =>
    list.filter((d) => d.end > shift).map((d) => ({ ...d, start: Math.max(0, d.start - shift), end: d.end - shift }));
  const detections = move(res.detections);
  const missing = move(res.missing);
  // The carried words found nothing new: read the line alone, so a book said
  // again at a line's end doesn't drop the chapter in hand.
  if (detections.length === 0 && missing.length === 0) return detect(text, shape, ctx);
  return { context: res.context, detections, missing };
}
