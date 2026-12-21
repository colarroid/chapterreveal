// The many ways a reference is said, put in the one order the parser reads: book, chapter, verse.
// "Verse sixteen of the third chapter of John", "Paul's first letter to the Corinthians, chapter
// thirteen", "the twenty third Psalm", "the first three verses of Psalm 23", "the next chapter,
// verse one". Written down ahead of being heard in a service (145 of 384 such lines were missed,
// 2026-12-21), rather than one at a time as each is missed.
//
// Works on tokens (tokenize.ts), before the parser: what moves keeps the place in the text of the
// whole phrase it came from, so a detection still points at the words said.

import type { BibleShape } from "./parser";
import { readOrdinal, type Token } from "./tokenize";

type BookAt = (tokens: Token[], i: number) => { book: number; end: number } | null;
interface InHand {
  book?: number;
  chapter?: number;
  recent?: [book: number, chapter: number][];
}

const CHAPTER = new Set(["chapter", "chapters"]);
const VERSE = new Set(["verse", "verses", "vs", "vss"]);
const FILLER = new Set(["uh", "um", "ehm", "er", "erm", "ah"]);
/** A number misheard right after "chapter", when a verse follows it: "chapter tree verse sixteen". */
const MISHEARD: Record<string, number> = { won: 1, to: 2, too: 2, tree: 3, free: 3, for: 4, fore: 4, ate: 8, tin: 10 };
/** The books that come in parts, by the name both parts share. */
const IN_PARTS = new Set(["corinthians", "corinthian", "kings", "samuel", "chronicles", "thessalonians", "timothy", "peter"]);
const PART = ["", "first", "second", "third"];
/** Between "of" and the book: "of the gospel according to Saint John", "of the book of". */
const TO_BOOK = new Set(["the", "book", "gospel", "letter", "epistle", "of", "according", "to", "saint", "st", "prophet", "apostle"]);

const n = (t: Token | undefined) => t?.num;
const word = (t: Token | undefined) => t?.text ?? "";

/** An ordinal after the numbers were folded: "sixteenth", "23rd", 20 + "third", 120 + "first". */
function ordinalAt(tokens: Token[], i: number): { value: number; used: number } | null {
  const t = tokens[i];
  if (!t) return null;
  const units: Record<string, number> = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9 };
  if (t.num !== undefined) {
    const u = units[word(tokens[i + 1])];
    return u !== undefined && t.num >= 20 && t.num % 10 === 0 ? { value: t.num + u, used: 2 } : null;
  }
  return readOrdinal(tokens, i);
}

/** `parts` standing where tokens a to b (not included) were: each with the whole phrase's place in the text. */
function put(tokens: Token[], a: number, b: number, parts: Token[]): void {
  const start = tokens[a].start;
  const end = tokens[b - 1].end;
  tokens.splice(a, b - a, ...parts.map((p) => ({ ...p, start, end })));
}

const kw = (text: string): Token => ({ text, start: 0, end: 0 });
const number = (value: number): Token => ({ text: String(value), num: value, start: 0, end: 0 });

/** The verses said from i ("verse 16", "verses 3 to 12", "verse 1, 2 and 3"): where they end, or i when none are. */
function versesEnd(tokens: Token[], i: number): number {
  if (!VERSE.has(word(tokens[i])) || n(tokens[i + 1]) === undefined) return i;
  let j = i + 2;
  for (;;) {
    let k = j;
    while (k < j + 3 && (["to", "through", "till", "until", "and", ",", "-", "–", "—"].includes(word(tokens[k])) || VERSE.has(word(tokens[k])))) k += 1;
    if (k === j || n(tokens[k]) === undefined) return j;
    j = k + 1;
  }
}

/** The book after "of" ("of the gospel of John", "of Romans"), skipping the words before its name. */
function bookAfterOf(tokens: Token[], i: number, bookAt: BookAt): { at: number; end: number; book: number } | null {
  if (word(tokens[i]) !== "of" && !(/^(?:in|from)$/.test(word(tokens[i])) && word(tokens[i + 1]) === "the" && TO_BOOK.has(word(tokens[i + 2])))) return null;
  for (let j = i + 1; j < i + 8 && tokens[j]; j++) {
    const m = bookAt(tokens, j);
    if (m) return { at: j, end: m.end, book: m.book };
    if (!TO_BOOK.has(word(tokens[j]))) return null;
  }
  return null;
}

/** The chapter named last before token i in this line ("Psalm twenty three, the first three verses"). */
function refBefore(tokens: Token[], i: number, bookAt: BookAt): { book: number; chapter: number } | null {
  let found: { book: number; chapter: number } | null = null;
  for (let j = 0; j < i; j++) {
    const m = bookAt(tokens, j);
    if (!m) continue;
    const at = CHAPTER.has(word(tokens[m.end])) ? m.end + 1 : m.end;
    if (at < i && n(tokens[at]) !== undefined) found = { book: m.book, chapter: n(tokens[at])! };
  }
  return found;
}

/** The tokens of a line, with every reference in it in the parser's order. A new array only when something changed. */
export function inOrder(input: Token[], hand: InHand, bible: BibleShape, bookAt: BookAt): Token[] {
  const tokens = [...input];

  for (let i = 0; i < tokens.length; i++) {
    const w = word(tokens[i]);

    // "John chapter, uh, three verse, uh, sixteen": the hesitation between "chapter" and its number.
    if (CHAPTER.has(w) || VERSE.has(w)) {
      let j = i + 1;
      let filled = false;
      while (tokens[j] && (word(tokens[j]) === "," || FILLER.has(word(tokens[j])))) {
        filled ||= FILLER.has(word(tokens[j]));
        j += 1;
      }
      // Not a chapter mumbled with no verse, in the book already in hand: "Isaiah chapter six verse one to
      // four. You know where, Isaiah chapter, ah, four?" stays in Isaiah 6 (2026-11-18).
      const verseNext = VERSE.has(word(tokens[word(tokens[j + 1]) === "," ? j + 2 : j + 1])) || n(tokens[j + 1]) !== undefined;
      const reading = hand.chapter !== undefined ? hand.book : hand.recent?.[0]?.[0];
      const inHand = reading !== undefined && [i - 3, i - 2, i - 1].some((k) => k >= 0 && bookAt(tokens, k)?.book === reading);
      if (filled && n(tokens[j]) !== undefined && (VERSE.has(w) || verseNext || !inHand)) tokens.splice(i + 1, j - i - 1);
    }

    // "Chapter tree verse sixteen", "chapter sixth verse thirty three": the number misheard, or said as an ordinal.
    if (CHAPTER.has(w) && n(tokens[i + 1]) === undefined) {
      const ord = ordinalAt(tokens, i + 1);
      const value = ord?.value ?? MISHEARD[word(tokens[i + 1])];
      const after = i + 1 + (ord?.used ?? 1);
      const verse = word(tokens[after]) === "," ? after + 1 : after;
      if (value !== undefined && VERSE.has(word(tokens[verse])) && n(tokens[verse + 1]) !== undefined) put(tokens, i + 1, after, [number(value)]);
    }

    // "Paul's first letter to the Corinthians", "the third epistle of John": First Corinthians, Third John.
    if (/^(?:first|second|third|1st|2nd|3rd)$/.test(w) && /^(?:letter|epistle)$/.test(word(tokens[i + 1]))) {
      let j = i + 2;
      while (j < i + 9 && (TO_BOOK.has(word(tokens[j])) || /^(?:paul|by|from|written)$/.test(word(tokens[j])))) j += 1;
      const named = [kw(PART[Number(w[0])] ?? w), ...tokens.slice(j, j + 1)];
      if (tokens[j] && bookAt(named, 0)?.end === 2) put(tokens, i, j + 1, named);
    }

    // "Corinthians one, chapter thirteen", "Kings two chapter five": First Corinthians, Second Kings.
    if (IN_PARTS.has(w) && (n(tokens[i + 1]) === 1 || n(tokens[i + 1]) === 2) && !/^(?:first|second|1st|2nd)$/.test(word(tokens[i - 1])) && n(tokens[i - 1]) === undefined) {
      const c = word(tokens[i + 2]) === "," ? i + 3 : i + 2;
      if (CHAPTER.has(word(tokens[c]))) put(tokens, i, i + 2, [kw(PART[n(tokens[i + 1])!]), tokens[i]]);
    }

    // "The Revelation of John chapter twelve": Revelation, not John.
    if (/^revelations?$/.test(w) && word(tokens[i + 1]) === "of") {
      const j = /^(?:saint|st)$/.test(word(tokens[i + 2])) ? i + 3 : i + 2;
      if (word(tokens[j]) === "john") tokens.splice(i + 1, j - i);
    }

    // "The twenty third Psalm", "the ninety first Psalm verse one", "Psalm number ninety one".
    const ord = ordinalAt(tokens, i);
    if (ord && /^psalms?$/.test(word(tokens[i + ord.used])) && ord.value <= 150 && n(tokens[i + ord.used + 1]) === undefined && !CHAPTER.has(word(tokens[i + ord.used + 1]))) {
      put(tokens, i, i + ord.used + 1, [kw("psalm"), number(ord.value)]);
    } else if (/^psalms?$/.test(w)) {
      if (word(tokens[i + 1]) === "number" && n(tokens[i + 2]) !== undefined) tokens.splice(i + 1, 1);
      // "Psalm one nineteen one oh five": Psalm 119, verse 105 (Psalm 1 has six verses).
      const [a, b, c] = [n(tokens[i + 1]), n(tokens[i + 2]), n(tokens[i + 3])];
      if (a === 1 && b !== undefined && b > 6 && b <= 50 && c !== undefined) put(tokens, i + 1, i + 4, [number(100 + b), kw("verse"), number(c)]);
    }
  }

  // "John three colon sixteen", "John three versus sixteen": the sign, or "verse", between a book's two numbers.
  for (let i = 0; i < tokens.length; i++) {
    const m = bookAt(tokens, i);
    if (!m) continue;
    const c = CHAPTER.has(word(tokens[m.end])) ? m.end + 1 : m.end;
    if (n(tokens[c]) === undefined) continue;
    if (/^(?:colon|column|versus|vessel|vessels|first|fast|vast)$/.test(word(tokens[c + 1])) && n(tokens[c + 2]) !== undefined) tokens[c + 1] = { ...tokens[c + 1], text: "verse" };
    // "Matthew five from three to twelve": its verses three to twelve.
    if (word(tokens[c + 1]) === "from" && n(tokens[c + 2]) !== undefined && /^(?:to|till|until|down|through)$/.test(word(tokens[c + 3]))) tokens[c + 1] = { ...tokens[c + 1], text: "verse" };
  }

  // Verse three "down to", "up to", "through to", "all the way to" twelve: a range.
  for (let i = 0; i < tokens.length; i++) {
    if (n(tokens[i]) === undefined || !(VERSE.has(word(tokens[i - 1])) || n(tokens[i - 1]) !== undefined || word(tokens[i - 1]) === ":")) continue;
    let j = i + 1;
    while (j < i + 5 && /^(?:down|up|through|all|the|way|right|straight)$/.test(word(tokens[j]))) j += 1;
    if (j === i + 1 || !/^(?:to|till|until)$/.test(word(tokens[j]))) continue;
    if (n(tokens[VERSE.has(word(tokens[j + 1])) ? j + 2 : j + 1]) !== undefined) tokens.splice(i + 1, j - i - 1);
  }
  // "Between verse three and verse twelve".
  for (let i = 0; i < tokens.length; i++) {
    if (word(tokens[i]) !== "between" || !VERSE.has(word(tokens[i + 1])) || n(tokens[i + 2]) === undefined || word(tokens[i + 3]) !== "and") continue;
    const b = VERSE.has(word(tokens[i + 4])) ? i + 5 : i + 4;
    if (n(tokens[b]) !== undefined) put(tokens, i, b + 1, [kw("verse"), tokens[i + 2], kw("to"), tokens[b]]);
  }

  // "The third chapter of John, verse sixteen", "chapter three verse sixteen of the gospel of John": the book first.
  for (let i = 0; i < tokens.length; i++) {
    if (!CHAPTER.has(word(tokens[i])) || n(tokens[i + 1]) === undefined || (i > 0 && bookEndsAt(tokens, i, bookAt))) continue;
    const v = word(tokens[i + 2]) === "," ? i + 3 : i + 2;
    const vEnd = versesEnd(tokens, v);
    const of = bookAfterOf(tokens, vEnd > v ? vEnd : i + 2, bookAt);
    // Its own numbers after it ("chapter three of Romans eight"): not this chapter's book.
    if (!of || n(tokens[of.end]) !== undefined || CHAPTER.has(word(tokens[of.end]))) continue;
    if (n(tokens[i + 1])! > bible.chapters(of.book)) continue;
    put(tokens, i, of.end, [...tokens.slice(of.at, of.end), tokens[i], tokens[i + 1], ...(vEnd > v ? tokens.slice(v, vEnd) : [])]);
  }

  // "Verse twenty eight of Romans eight", "verse sixteen of the third chapter of John" (its chapter now after its book).
  for (let i = 0; i < tokens.length; i++) {
    const vEnd = versesEnd(tokens, i);
    if (vEnd === i) continue;
    const of = bookAfterOf(tokens, vEnd, bookAt);
    if (!of) continue;
    const c = CHAPTER.has(word(tokens[of.end])) ? of.end + 1 : of.end;
    if (n(tokens[c]) === undefined || n(tokens[c])! > bible.chapters(of.book)) continue;
    // Romans eight's own verse after it: that one's the reference.
    const next = word(tokens[c + 1]) === "," ? c + 2 : c + 1;
    if (VERSE.has(word(tokens[next])) || n(tokens[c + 1]) !== undefined || word(tokens[c + 1]) === ":") continue;
    put(tokens, i, c + 1, [...tokens.slice(of.at, of.end), kw("chapter"), tokens[c], ...tokens.slice(i, vEnd)]);
  }

  // "The first three verses of Psalm 23", "Matthew 28, the last two verses", "the last verse of that chapter".
  for (let i = 0; i < tokens.length; i++) {
    const w = word(tokens[i]);
    if (w !== "first" && w !== "last") continue;
    const many = n(tokens[i + 1]);
    const v = many === undefined ? i + 1 : i + 2;
    if (!VERSE.has(word(tokens[v])) || n(tokens[v + 1]) !== undefined || (w === "first" && many === undefined)) continue;
    const count = many ?? 1;
    const from = i > 0 && word(tokens[i - 1]) === "the" ? i - 1 : i;
    const verses = (book: number, chapter: number): Token[] | null => {
      if (chapter > bible.chapters(book)) return null;
      const all = bible.verses(book, chapter);
      if (count < 1 || count > all) return null;
      const a = w === "first" ? 1 : all - count + 1;
      return count === 1 ? [kw("verse"), number(a)] : [kw("verse"), number(a), kw("to"), number(a + count - 1)];
    };
    const of = bookAfterOf(tokens, v + 1, bookAt);
    if (of) {
      const c = CHAPTER.has(word(tokens[of.end])) ? of.end + 1 : of.end;
      const at = n(tokens[c]) !== undefined ? verses(of.book, n(tokens[c])!) : null;
      if (at) put(tokens, from, c + 1, [...tokens.slice(of.at, of.end), kw("chapter"), tokens[c], ...at]);
      continue;
    }
    const before = refBefore(tokens, from, bookAt);
    const near = before ?? (hand.book !== undefined && hand.chapter !== undefined ? { book: hand.book, chapter: hand.chapter } : null);
    if (!near) continue;
    // In the chapter in hand only when it's asked for: "read the first five verses", "the last verse of that
    // chapter". Not "the last verse we read".
    const ofIt = word(tokens[v + 1]) === "of" && /^(?:that|this|the)$/.test(word(tokens[v + 2]));
    const chapterEnd = ofIt ? (word(tokens[v + 3]) === "same" ? v + 5 : v + 4) : v + 1;
    const ofThatChapter = ofIt && CHAPTER.has(word(tokens[chapterEnd - 1]));
    const asked = many !== undefined && /^(?:read|reading|take|to|at)$/.test(word(tokens[from - 1])) && !/^(?:we|i|you|that|he)$/.test(word(tokens[v + 1]));
    if (!before && !ofThatChapter && !asked) continue;
    const at = verses(near.book, near.chapter);
    if (at) put(tokens, from, ofThatChapter ? chapterEnd : v + 1, at);
  }

  // "The next chapter, verse one", "the chapter before, verse one": from the chapter in hand.
  if (hand.book !== undefined && hand.chapter !== undefined) {
    for (let i = 0; i < tokens.length; i++) {
      const step = /^(?:next|following)$/.test(word(tokens[i])) && CHAPTER.has(word(tokens[i + 1])) ? 1 : /^(?:previous|preceding)$/.test(word(tokens[i])) && CHAPTER.has(word(tokens[i + 1])) ? -1 : CHAPTER.has(word(tokens[i])) && /^(?:before|after)$/.test(word(tokens[i + 1])) ? (word(tokens[i + 1]) === "before" ? -1 : 1) : 0;
      if (!step) continue;
      const v = word(tokens[i + 2]) === "," ? i + 3 : i + 2;
      const chapter = hand.chapter + step;
      if (!VERSE.has(word(tokens[v])) || n(tokens[v + 1]) === undefined || chapter < 1 || chapter > bible.chapters(hand.book)) continue;
      put(tokens, i, i + 2, [kw("chapter"), number(chapter)]);
    }
  }
  return tokens;
}

/** Whether a book's name ends just before token i ("John chapter 3": this chapter has its book already). */
function bookEndsAt(tokens: Token[], i: number, bookAt: BookAt): boolean {
  const at = word(tokens[i - 1]) === "," ? i - 1 : i;
  for (let j = Math.max(0, at - 4); j < at; j++) if (bookAt(tokens, j)?.end === at) return true;
  return false;
}
