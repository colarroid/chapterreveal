"use client";

// A passage named without its verse ("Philippians two", or just "I think
// it's in Philippians"), and then the verse described in the preacher's own
// words: the verse found in that book or chapter by meaning. Any book, any
// chapter. At The Hope Nation Church (2026-11-29) the pastor said "I think
// it's in Philippians… Philippians two… Paul was saying that I desire that
// you have compassion even more for people than you have for yourself…
// people should treat others first. If you can get there.", and nothing came
// up for 40 seconds.
//
// Each line said since is compared with every verse of the book or chapter
// (the open model's index of the whole Bible, KJV and BSB wording:
// lib/scripture/verse-match.ts, on this computer, no cost), each verse scored
// by its closest line: lines one by one, not all together, as "if you can get
// there" and "further down in that same Philippians two" drowned the meaning
// otherwise. What's found is offered as cards for the operator, never put up
// by itself: within one chapter the nearest verse is often only a little
// ahead of the next.

import { BOOKS, ORDINAL_WORDS } from "@/lib/scripture/books";
import { matchWithin, type VerseHit } from "@/lib/scripture/verse-match";

/** After a book or chapter is named on its own, the words said for this long are matched against it. */
export const PASSAGE_FIND_MS = 60_000;
/** Words enough to say what the verse is about, before looking. */
export const PASSAGE_FIND_WORDS = 8;
/** A verse this close or closer is offered. */
export const PASSAGE_FIND_SCORE = 0.6;
/** Other verses are offered too when this close to the nearest (up to PASSAGE_FIND_MOST). */
export const PASSAGE_FIND_NEAR = 0.04;
export const PASSAGE_FIND_MOST = 3;
/** The lines said since that are compared: the latest this many. */
export const PASSAGE_FIND_LINES = 10;

/** The verses to offer, from hits best first: the nearest, and any as near. */
export function pickNear(hits: VerseHit[]): VerseHit[] {
  const first = hits[0];
  if (!first || first.score < PASSAGE_FIND_SCORE) return [];
  return hits.filter((h) => h.score >= PASSAGE_FIND_SCORE && first.score - h.score <= PASSAGE_FIND_NEAR).slice(0, PASSAGE_FIND_MOST);
}

/**
 * Clear enough to move the chapter up (at verse 1) to it: the only verse
 * near, and this close. Within a chapter the nearest is often only a little
 * ahead of the next (Philippians 2:3 0.70, 2:5 0.69): then both stay cards.
 */
export const PASSAGE_MOVE_SCORE = 0.7;

/** The one verse to move to, from what pickNear chose; null when it isn't clear. */
export function clearOne(near: VerseHit[]): VerseHit | null {
  return near.length === 1 && near[0].score >= PASSAGE_MOVE_SCORE ? near[0] : null;
}

/** The verse(s) of a book or chapter that the lines `said` describe. Null while the model is loading. */
export async function findInPassage(scope: { book: number; chapter?: number }, said: string[]): Promise<VerseHit[] | null> {
  const lines = said.slice(-PASSAGE_FIND_LINES).filter((l) => l.trim());
  const hits = await matchWithin(lines, scope, 8);
  return hits ? pickNear(hits) : null;
}

/**
 * Looking for a verse in a book, not yet at a chapter: "I think it's in
 * Philippians", "it's somewhere in Proverbs", "help me find it in James".
 * Only with words like those: a book is named in passing all through a
 * sermon ("as Paul wrote to the Romans").
 */
const LOOKING = /\b(?:i think it'?s in|it'?s (?:somewhere )?in|somewhere in|is it (?:not )?in|it is in|found in|help me (?:find|get|go)|can you (?:find|get)|if you can (?:find|get)|look(?:ing)? for it)\b/;
const BOOK_NAMES = BOOKS.flatMap((b, i) => (b.commonWord ? [] : [b.name.replace(/^\d\s+/, "").toLowerCase(), ...b.spoken].map((n) => ({ i, n, ordinal: b.ordinal }))));
const ORDINALS = Object.keys(ORDINAL_WORDS).sort((a, b) => b.length - a.length);
const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
const BOOK_RE = new RegExp(`\\b(?:(${ORDINALS.map(escape).join("|")})\\s+)?(${[...new Set(BOOK_NAMES.map((b) => b.n))].sort((a, b) => b.length - a.length).map(escape).join("|")})\\b`);

/** The book a line says the verse is in, when it's looking for one (LOOKING) and names a book. */
export function bookLookedIn(text: string): number | null {
  const t = text.toLowerCase().replace(/[’`]/g, "'");
  if (!LOOKING.test(t)) return null;
  const m = BOOK_RE.exec(t);
  if (!m) return null;
  const name = m[2].replace(/\s+/g, " ");
  const ordinal = m[1] ? ORDINAL_WORDS[m[1]] : undefined;
  const books = [...new Set(BOOK_NAMES.filter((b) => b.n === name && (b.ordinal === undefined || b.ordinal === ordinal)).map((b) => b.i))];
  // "Corinthians" with no number: first or second? Not known, so not looked in.
  return books.length === 1 ? books[0] : null;
}

/**
 * A chapter asked for, not just named: "If you can help me go there,
 * Philippians two" (The Hope Nation Church, 2026-11-29), "turn with me to
 * Romans eight", "open your Bible to John chapter three", "let's go to Psalm
 * 23". With Auto on, the chapter goes up at verse 1 while the preacher finds
 * the verse; a chapter named in passing ("in Romans eight Paul says") waits
 * for its verse as before.
 */
const ASKING = /\b(?:help me (?:go|get|turn|find)|(?:let'?s|let us|we(?:'ll| will| are going to| are gonna)?|you can|can you|could you|please|kindly|everybody|everyone|quickly) (?:all )?(?:go|turn|get|open|flip|move)|(?:go|turn|flip|come) (?:with me )?to|open (?:your|our|the) bibles?|(?:go|get) there|our (?:text|scripture) (?:is|today|this morning|this evening)|(?:we(?:'re| are| will be|'ll be)) reading (?:from|in))\b/;

/** "Turn to your neighbour and say…": not asking for a passage. */
const NEIGHBOUR = /\bturn to (?:your|the|somebody|someone)\b[^.?!]*\b(?:neighbou?r|person|left|right)\b/;

export function chapterAsked(text: string): boolean {
  const t = text.toLowerCase().replace(/[’`]/g, "'");
  return ASKING.test(t) && !NEIGHBOUR.test(t);
}
