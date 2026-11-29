// The Likely verses of a past service: references and verses read that the
// console would have offered as cards, not sure enough to go up by
// themselves, with the words heard up to them. For the AI second look's
// replay (api/sermons/verify/replay): would it have put the right ones up?

import type { Translation } from "@/lib/scripture/bible";
import { shapeOf, versesFor } from "@/lib/scripture/bible";
import { detectWithCarry, formatRef, unfinishedTail, type ParseContext } from "@/lib/scripture/parser";
import { recogniseQuote, withLineBefore, type VerseTextIndex } from "@/lib/scripture/verse-text";

export interface Likely {
  at: number;
  ref: string;
  text: string;
  heard: string;
  kind: string;
  confidence: number;
}

const CLEAR = 0.85;
const LIKELY = 0.6;

export function likelyVerses(segments: { start_ms: number; text: string }[], bible: Translation, index: VerseTextIndex): Likely[] {
  const shape = shapeOf(bible);
  let ctx: ParseContext = {};
  let carry: string | null = null;
  let last = "";
  let current: { book: number; chapter: number; verse: number } | null = null;
  const words: string[] = [];
  const out: Likely[] = [];
  const seen = new Map<string, number>();
  for (const g of segments) {
    words.push(...g.text.split(/\s+/).filter(Boolean));
    if (words.length > 200) words.splice(0, words.length - 200);
    const res = detectWithCarry(g.text, shape, ctx, carry);
    ctx = res.context;
    carry = unfinishedTail(carry ? `${carry} ${g.text}` : g.text);
    const found: { ref: { book: number; chapter: number; verseStart?: number; verseEnd?: number }; kind: string; confidence: number }[] = res.detections.map((d) => ({ ref: d.ref, kind: d.kind, confidence: d.confidence }));
    const first = res.detections[0];
    if (first?.ref.verseStart !== undefined) current = { book: first.ref.book, chapter: first.ref.chapter, verse: first.ref.verseStart };
    if (!res.detections.length) {
      const places = { current, named: ctx.book !== undefined && ctx.chapter !== undefined ? { book: ctx.book, chapter: ctx.chapter } : null, recent: [], misspoke: null };
      const f0 = recogniseQuote([{ index, id: bible.id }], withLineBefore(last, g.text), places, g.text);
      const f = f0 ? { hit: f0.hit } : null;
      const c = f0?.confidence ?? null;
      if (f && c !== null) {
        found.push({ ref: { book: f.hit.book, chapter: f.hit.chapter, verseStart: f.hit.verse }, kind: "quote", confidence: c });
        current = { book: f.hit.book, chapter: f.hit.chapter, verse: f.hit.verse };
      }
    }
    last = g.text;
    for (const d of found) {
      if (d.ref.verseStart === undefined || d.confidence < LIKELY || d.confidence >= CLEAR) continue;
      const ref = formatRef(d.ref);
      // As the console: each verse looked at once in a while.
      if (g.start_ms - (seen.get(ref) ?? -Infinity) < 30_000) continue;
      seen.set(ref, g.start_ms);
      const text = versesFor(bible, d.ref).map((v) => v.text).join(" ").slice(0, 700);
      if (text) out.push({ at: g.start_ms, ref, text, heard: words.slice(-70).join(" "), kind: d.kind, confidence: d.confidence });
    }
  }
  return out;
}
