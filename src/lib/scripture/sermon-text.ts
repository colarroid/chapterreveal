import { soundsLikeScripture } from "@/lib/live/paraphrase-cue";
import { BOOKS } from "./books";
import { contextAfterWords, followupByWords } from "./followup-words";
import { contextAfterReading, detectWithCarry, formatRef, unfinishedTail, type BibleShape, type Detection, type ParseContext } from "./parser";
import { recogniseQuote, withLineBefore, type VerseTextIndex } from "./verse-text";

// A sermon's transcript from a text file (one sermon per file), to check
// scripture detection against preaching from other churches: YouTube's
// automatic captions as tactiq.io exports them ("00:01:03.280 fellowship with
// God today. And before we"), or plain text. Captions come a few seconds at a
// time; the console hears finished sentences, so they're joined back into
// sentences first. Then each is read as the console reads a live line
// (references, then a verse's own words), and what it couldn't place is listed:
// lines that sound like scripture, and lines that name a book.

export interface SermonLine {
  seq: number;
  /** From the start of the recording. */
  start_ms: number;
  text: string;
}
export interface SermonFile {
  title: string;
  url: string | null;
  lines: SermonLine[];
}

/** "01:02:03.456 words", "1:02:03 words", "62:03 words" (minutes and seconds, YouTube's own transcript). */
const STAMP = /^(?:(\d{1,2}):)?(\d{1,3}):(\d{2})(?:[.,](\d{1,3}))?(?:\s+(.*))?$/;
/** Caption noise: [music], [applause], speaker-change marks. */
const NOISE = /\[[^\]]*\]|>>/g;
/** A sentence ends here: the console's lines are about this long at most. */
const MAX_WORDS = 40;
/** A pause this long ends a line even without a full stop. */
const PAUSE_MS = 4000;

/**
 * A caption's words as a live line would have them: its HTML quotes decoded,
 * the noise out, and YouTube's way of writing "verse" in a reference
 * ("Acts 15:es 8", "Proverbs 15 and:e30") and its numbers stuck to a word
 * ("to9") put back as said.
 */
export function clean(text: string): string {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(NOISE, " ")
    .replace(/(\d)?:(?:es|e|is)\s*(\d)/gi, (_, before: string | undefined, d: string) => `${before ?? ""} verse ${d}`)
    .replace(/\b(to|and|verse|verses|chapter)(\d)/gi, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}

export function readSermonText(raw: string): SermonFile {
  const rows = raw.replace(/\r/g, "").split("\n");
  const head = rows.filter((r) => r.startsWith("#")).map((r) => r.replace(/^#+\s*/, "").trim());
  const title = head.find((h) => !/tactiq|transcript$/i.test(h) && !/^https?:\/\//.test(h)) ?? "";
  const url = head.find((h) => /^https?:\/\//.test(h)) ?? null;
  // Each caption with its time (plain text: about three words a second).
  const bits: { at: number; text: string }[] = [];
  let guess = 0;
  for (const r of rows) {
    if (!r.trim() || r.startsWith("#")) continue;
    const m = STAMP.exec(r.trim());
    const at = m ? ((+(m[1] ?? 0) * 60 + +m[2]) * 60 + +m[3]) * 1000 + +(m[4] ?? "0").padEnd(3, "0") : guess;
    const text = clean(m ? (m[5] ?? "") : r);
    guess = at + text.split(" ").length * 330;
    if (text) bits.push({ at, text });
  }
  // Joined into sentences: a full stop, question or exclamation ends one; so does a pause or a long run.
  const lines: SermonLine[] = [];
  let words: string[] = [];
  let start = 0;
  let lastAt = 0;
  const flush = () => {
    const text = words.join(" ").trim();
    if (text) lines.push({ seq: lines.length, start_ms: start, text });
    words = [];
  };
  for (const b of bits) {
    if (words.length && b.at - lastAt > PAUSE_MS) flush();
    lastAt = b.at;
    for (const w of b.text.split(" ")) {
      if (!words.length) start = b.at;
      words.push(w);
      if (/[.?!]["')]?$/.test(w) || words.length >= MAX_WORDS) flush();
    }
  }
  flush();
  return { title, url, lines };
}

export interface SermonFinding {
  at: number;
  text: string;
  /** A reference said ("John 3:16"), or a verse recognised from its words. */
  kind: "reference" | "quote";
  label: string;
  confidence: number;
}
export interface SermonCheck {
  lines: number;
  found: SermonFinding[];
  /** Sounds like scripture ("Jesus said…", "it is written…") but no verse was found. */
  unplaced: { at: number; text: string }[];
  /** Names a book of the Bible, but no verse was found. */
  named: { at: number; text: string; book: string }[];
}

/** Book names as said ("first corinthians" is "corinthians" here: enough to flag the line). */
const BOOK_WORDS = new Map(BOOKS.filter((b) => !b.commonWord && !b.deutero).flatMap((b) => b.spoken.map((s) => [s.replace(/^(first|second|third|1st|2nd|3rd|1|2|3)\s+/, ""), b.name] as const)));
const BOOK_RE = new RegExp(`\\b(${[...BOOK_WORDS.keys()].sort((a, b) => b.length - a.length).map((w) => w.replace(/\s+/g, "\\s+")).join("|")})\\b`, "i");

/** The sermon read as a console would read it live. */
export function checkSermon(sermon: SermonFile, shape: BibleShape, indexes: { index: VerseTextIndex; id: string }[], verseText?: (book: number, chapter: number, verse: number) => string | undefined): SermonCheck {
  const found: SermonFinding[] = [];
  const unplaced: SermonCheck["unplaced"] = [];
  const named: SermonCheck["named"] = [];
  let ctx: ParseContext = {};
  let carry: string | null = null;
  let last = "";
  let current: { book: number; chapter: number; verse: number } | null = null;
  for (const l of sermon.lines) {
    const res = detectWithCarry(l.text, shape, ctx, carry);
    // As the console: a "verse N" whose words are another recent chapter's verse N is that one's.
    if (verseText) {
      let moved: Detection | undefined;
      res.detections = res.detections.map((d) => {
        const m = followupByWords(d, l.text, ctx.recent, verseText);
        if (m !== d) moved = m;
        return m;
      });
      res.context = contextAfterWords(res.context, moved);
    }
    ctx = res.context;
    carry = unfinishedTail(carry ? `${carry} ${l.text}` : l.text);
    for (const d of res.detections) found.push({ at: l.start_ms, text: l.text, kind: "reference", label: formatRef(d.ref), confidence: d.confidence });
    const first = res.detections[0];
    if (first?.ref.verseStart !== undefined) current = { book: first.ref.book, chapter: first.ref.chapter, verse: first.ref.verseStart };
    let placed = res.detections.length > 0;
    if (!placed && indexes.length) {
      const places = { current, named: ctx.book !== undefined && ctx.chapter !== undefined ? { book: ctx.book, chapter: ctx.chapter } : null, recent: [], misspoke: null };
      const q = recogniseQuote(indexes, withLineBefore(last, l.text), places, l.text);
      if (q) {
        placed = true;
        found.push({ at: l.start_ms, text: l.text, kind: "quote", label: formatRef({ book: q.hit.book, chapter: q.hit.chapter, verseStart: q.hit.verse }), confidence: q.confidence });
        current = { book: q.hit.book, chapter: q.hit.chapter, verse: q.hit.verse };
        // As the console: read word for word, follow-ups mean its chapter.
        ctx = contextAfterReading(ctx, { ref: { book: q.hit.book, chapter: q.hit.chapter }, confidence: q.confidence });
      }
    }
    if (!placed) {
      if (soundsLikeScripture(l.text)) unplaced.push({ at: l.start_ms, text: l.text });
      const book = BOOK_RE.exec(l.text.toLowerCase())?.[1];
      if (book) named.push({ at: l.start_ms, text: l.text, book: BOOK_WORDS.get(book.replace(/\s+/g, " ")) ?? book });
    }
    last = l.text;
  }
  return { lines: sermon.lines.length, found, unplaced, named };
}

/** 01:23:45 */
export const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");
};
