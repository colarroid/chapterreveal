// The lines of a past service that would have been asked about as a verse
// in the preacher's own words, as the console does it live
// (scriptures/use-live-service.ts: nothing named, nothing quoted word for
// word, and the line sounds like scripture), for the replay
// (api/sermons/paraphrase/replay).

import type { Translation } from "@/lib/scripture/bible";
import { shapeOf } from "@/lib/scripture/bible";
import { detectWithCarry, unfinishedTail, type ParseContext } from "@/lib/scripture/parser";
import { bestQuote, quoteConfidence, type VerseTextIndex } from "@/lib/scripture/verse-text";
import { soundsLikeScripture, wordsAfterCue } from "./paraphrase-cue";

/** As PARAPHRASE_EVERY_MS in use-live-service.ts. */
const EVERY_MS = 6000;

export function paraphraseAsks(segments: { start_ms: number; text: string }[], bible: Translation, index: VerseTextIndex): { at: number; heard: string }[] {
  const shape = shapeOf(bible);
  let ctx: ParseContext = {};
  let carry: string | null = null;
  let last = "";
  let current: { book: number; chapter: number; verse: number } | null = null;
  let cueLine: string | null = null;
  let askedAt = -Infinity;
  const asks: { at: number; heard: string }[] = [];
  for (const seg of segments) {
    const text = seg.text;
    const res = detectWithCarry(text, shape, ctx, carry);
    ctx = res.context;
    carry = unfinishedTail(carry ? `${carry} ${text}` : text);
    let matched = res.detections.length > 0;
    const named = res.detections[0];
    if (named?.ref.verseStart !== undefined) current = { book: named.ref.book, chapter: named.ref.chapter, verse: named.ref.verseStart };
    if (!matched) {
      const places = { current, named: ctx.book !== undefined && ctx.chapter !== undefined ? { book: ctx.book, chapter: ctx.chapter } : null, recent: [], misspoke: null };
      const f = bestQuote([{ index, id: bible.id }], `${last} ${text}`, places);
      if (f && quoteConfidence(f.hit, places) !== null) {
        matched = true;
        current = { book: f.hit.book, chapter: f.hit.chapter, verse: f.hit.verse };
      }
    }
    last = text;
    if (matched) {
      cueLine = null;
      continue;
    }
    const cueHere = soundsLikeScripture(text);
    const waiting = cueLine;
    cueLine = null;
    if (cueHere && wordsAfterCue(text) < 6) {
      cueLine = text;
      continue;
    }
    if (!cueHere && !waiting) continue;
    if (seg.start_ms - askedAt < EVERY_MS) continue;
    askedAt = seg.start_ms;
    asks.push({ at: seg.start_ms, heard: waiting ? `${waiting} ${text}` : text });
  }
  return asks;
}
