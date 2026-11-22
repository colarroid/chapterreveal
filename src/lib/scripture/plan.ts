// The day's scriptures, entered before the service (Scriptures → Today's
// scriptures; scripture_plans, migration 0083). Knowing the sermon's
// passages, the console:
// - tells the transcriber to expect their distinctive words;
// - takes a reference to one of them, or its words read aloud, as clear
//   (a "Likely" one goes up by itself), since the preacher was always going
//   to read it;
// - offers each as a button;
// - shows each in the translation chosen for it, when one was (the one the
//   preacher reads from), unless the words read aloud were another's.
// Most wrong verses in the midweek services of 2026-11-18/19 came from
// guessing among the whole Bible.

import { versesFor, type Translation } from "./bible";
import { formatRef, parseSearch, type BibleShape, type Detection, type VerseRef } from "./parser";

/** A passage of the day, and the translation it's to be shown in, when one was chosen. */
export interface Planned {
  ref: VerseRef;
  /** A translation's id ("nkjv"). */
  translation?: string;
}

// Stored as written, the translation after an @: "Romans 8:28 @nkjv". A list
// saved before translations could be chosen has none, and reads as before.
const TRANSLATION_AT = /\s+@([a-z0-9][a-z0-9_-]*)\s*$/i;

/** One stored entry: the reference as written, and its translation's id if it has one. */
export function splitEntry(entry: string): { text: string; translation?: string } {
  const m = entry.match(TRANSLATION_AT);
  return m ? { text: entry.slice(0, m.index).trim(), translation: m[1].toLowerCase() } : { text: entry.trim() };
}

/** An entry to store: "Romans 8:28", or "Romans 8:28 @nkjv" with a translation. */
export const joinEntry = (label: string, translation?: string) => (translation ? `${label} @${translation}` : label);

/** The day's passages as stored, read as references (the ones that read as one), each with its translation. */
export function readPlanned(entries: string[], bible: BibleShape): Planned[] {
  const out: Planned[] = [];
  for (const e of entries) {
    const { text, translation } = splitEntry(e);
    const ref = parseSearch(text, bible);
    if (ref && !out.some((x) => formatRef(x.ref) === formatRef(ref))) out.push(translation ? { ref, translation } : { ref });
  }
  return out;
}

/** The day's passages as written, read as references (the ones that read as one). */
export function readPlan(refs: string[], bible: BibleShape): VerseRef[] {
  return readPlanned(refs, bible).map((p) => p.ref);
}

/**
 * A reference to one of the day's passages, in the translation chosen for
 * it. Not a verse recognised from words read aloud: what the room hears is
 * what it reads, so a quote stays in the wording it was read in.
 */
export function inPlannedTranslation(d: Detection, planned: Planned[]): Detection {
  if (d.translation || d.kind === "quote" || !planned.length) return d;
  const p = planned.find((x) => x.translation && inPlan(d.ref, [x.ref]));
  return p ? { ...d, translation: p.translation } : d;
}

/** Whether a reference is (in) one of the day's passages: a chapter planned takes any verse of it. */
export function inPlan(ref: VerseRef, plan: VerseRef[]): boolean {
  return plan.some((p) => {
    if (p.book !== ref.book || p.chapter !== ref.chapter) return false;
    if (p.verseStart === undefined || ref.verseStart === undefined) return true;
    const from = p.verseStart;
    const to = p.verseEnd ?? p.verseStart;
    return ref.verseStart <= to && (ref.verseEnd ?? ref.verseStart) >= from;
  });
}

/** Planned: as sure as Clear from Likely up. */
const PLANNED = 0.9;
const LIKELY = 0.6;

/** A Likely reference to one of the day's passages, made Clear. Others as they were. */
export function withPlan(d: Detection, plan: VerseRef[]): Detection {
  if (!plan.length || d.ref.verseStart === undefined || d.confidence < LIKELY || d.confidence >= PLANNED || !inPlan(d.ref, plan)) return d;
  return { ...d, confidence: PLANNED, planned: true };
}

// Words every verse has; not worth telling the transcriber.
const COMMON = new Set(
  ("that which there their these those shall shalt unto upon with will have hath said saith what when where whom whose them they thee thou thy your yours from into unto about after again against before being because every were would could should also even only other over under such than then this very more most made make many came come know known give given into lord said said").split(" "),
);

/** Up to `max` distinctive words of the day's passages, for the transcriber to expect. */
export function planKeyterms(plan: VerseRef[], bible: Translation, max = 20): string[] {
  const counts = new Map<string, number>();
  for (const p of plan.slice(0, 10)) {
    const r = p.verseStart === undefined ? { ...p, verseStart: 1, verseEnd: 3 } : { ...p, verseEnd: Math.min(p.verseEnd ?? p.verseStart, p.verseStart + 9) };
    for (const v of versesFor(bible, r))
      for (const w of v.text.toLowerCase().match(/[a-z']+/g) ?? []) if (w.length >= 6 && !COMMON.has(w) && !w.endsWith("eth")) counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  // Longest first: the rarest, most mishearable words.
  return [...counts.keys()].sort((a, b) => b.length - a.length).slice(0, max);
}
