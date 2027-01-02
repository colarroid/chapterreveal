// The Scriptures console's settings and shapes: what's selected, a
// reference's slides, sermon points, and the timings Auto works by.

import { markIn } from "@/lib/scripture/answer-mark";
import { buildSlides, type Slide, type Translation } from "@/lib/scripture/bible";
import { formatRef, refKey, type VerseRef } from "@/lib/scripture/parser";

/**
 * What's on screen, for Auto: the verse, or a word card from it (another
 * key, so the verse itself can come back when it's read again).
 */
export const shownKey = (sel: Selection, slide: Slide) => (slide.kind === "word" ? `word:${refKey(sel.ref)}` : refKey(sel.ref));

/** Words heard this recently still count as the verse being read. */
export const READING_HOLD_MS = 4000;
/** Auto's pick replaced or cleared by the operator within this long: a correction, for the service report. */
export const CORRECTED_MS = 20_000;
/** The same decision about the same verse is recorded again only after this long. */
export const DECIDED_AGAIN_MS = 30_000;
/** The AI's yes to a Likely verse later than this after asking: the moment has passed, it stays a card. */
export const VERIFY_LATE_MS = 6000;
/**
 * A spoken "next" or "back" this soon after the operator moved the verse by
 * hand is what they just did: it isn't done again. The words reach the
 * console a second or two after they're said, often just after the click.
 */
export const VOICE_AFTER_HAND_MS = 4000;
/** And one heard this soon after the reading moved the screen on by itself: the same "next" ("The next one." moves it before the sentence is finished). */
export const VOICE_AFTER_READ_MS = 5000;
/**
 * Whether the AI's yes puts a Likely verse up by itself. On since its
 * replay over past services (2026-11-19, the first 40 of 285): all 26 of its
 * yes were the verse the preacher was on, and its no kept the chance
 * matches (Joshua 7:15, 2 Samuel 13:32…) as cards. Its answers are kept with
 * the service either way (auto_decisions).
 */
export const SECOND_LOOK_SHOWS = true;
export const TRANSLATION_KEY = "scripture.translation";
/** How long a chapter that was on screen stays a place a reading may go back to. */
export const RECENT_PASSAGE_MS = 6 * 60_000;

/** What the operator has put up: a reference laid out as slides, and which slide is showing. */
export interface Selection {
  ref: VerseRef;
  slides: Slide[];
  index: number;
  /** A range shown one verse at a time (read along): each slide holds one verse, or part of a long one. */
  oneByOne?: boolean;
}

/**
 * A reference's slides: verses grouped to fill each slide, or (a range read
 * along) one verse to a slide, a long verse still split in parts.
 */
export function slidesFor(bible: Translation, r: VerseRef, oneByOne: boolean): Slide[] {
  if (!oneByOne || r.verseStart === undefined || r.verseEnd === undefined || r.verseEnd <= r.verseStart) return buildSlides(bible, r);
  const out: Slide[] = [];
  for (let v = r.verseStart; v <= r.verseEnd; v++) {
    const slides = buildSlides(bible, { ...r, verseStart: v, verseEnd: v });
    out.push(...slides);
    // A block printed as one ("1-5", The Message): its slides once, then the verse after it.
    v = Math.max(v, ...slides.map((sl) => sl.lines[0]?.through ?? v));
  }
  return out;
}

/** The slides of a verse shown as an answer: the answer lit up in it (Slide.mark). */
export const withMark = (slides: Slide[], mark?: string): Slide[] => (mark ? slides.map((x) => ({ ...x, mark })) : slides);
/** The slide the answer is on, for a verse too long for one; the first otherwise. */
export const markedSlide = (slides: Slide[]): number => Math.max(0, slides.findIndex((x) => x.mark && x.lines.some((l) => markIn(l.text, x.mark!))));

export type ShowSource = "detected" | "search" | "step";

/** How a sermon point got on screen, kept with the service. */
export type PointShownHow = "auto" | "operator" | "edited" | "live_on";

/** A point the preacher numbered out loud, and the title the AI wrote for it (or the operator's edit of it). */
export interface SermonPoint {
  label: string;
  title: string;
  /** No title from the AI: why. The title is then the words as heard, for the operator to check. */
  untitled?: string;
  /**
   * Titled, but waiting for the operator (Auto on): why, said calmly on the
   * card. On 2026-11-15 Hope Nation's first point waited, its title not
   * sure ("the leader or the foreigner"), and looked like any other row
   * until the pastor pointed it out.
   */
  waiting?: string;
  /**
   * Points named in one breath ("Points 1–3"): each one's label and words,
   * up together on one slide. `title` then holds them joined, for the card.
   */
  points?: { label: string; title: string }[];
  /** The verse up when it was heard ("Philippians 2:3"), for the list of all points. */
  scripture?: string;
  /** Added or edited by the operator: the AI hearing the same label again doesn't replace it. */
  byHand?: boolean;
  /** When the preacher signposted it (ms): the scriptures from then until the next point are its. */
  heardAt?: number;
  /**
   * The sermon's title, not a point (lib/live/sermon-title.ts): first on the
   * list, up full screen in its own look, with the passage named with it.
   * Not one of the points in Show all, nor counted for the next label.
   */
  sermonTitle?: { passages?: string[] };
  /**
   * May not be a point: the AI turned it down, or wasn't sure of it after a plain "the first thing…". On its
   * row, said to be unsure, and left out of Show all until the operator edits it. Older ones fold away
   * (foldedPoints). They all did, behind a few grey words, until a real point went unseen there (Grace
   * Assembly, 2026-12-24); in 125 services there were about 50, so they're few enough to show.
   */
  faint?: boolean;
  /** Made without a number ("I want to make a point, and that point is…"): "Key point". */
  unnumbered?: boolean;
}

/** The title's passages (one or more), as a slide carries them. */
export const titleSlidePassages = (passages: string[] | undefined) => (passages?.length ? { passage: passages[0], passages } : {});

/** The title's row on the list of points. */
export const SERMON_TITLE_LABEL = "Sermon title";

/** The points alone, without the sermon's title. */
export const onlyPoints = (list: SermonPoint[]) => list.filter((p) => !p.sermonTitle);

/** A row that may not be a point (SermonPoint.faint), unless the operator made it theirs. */
export const isFaint = (p: SermonPoint) => !!p.faint && !p.byHand;

/** Unsure points kept in view: the latest this many. */
const UNSURE_SHOWN = 2;

/** The labels of the unsure points folded away: all but the latest UNSURE_SHOWN. */
export const foldedPoints = (list: SermonPoint[]): Set<string> => new Set(list.filter(isFaint).slice(0, -UNSURE_SHOWN).map((p) => p.label));

/** The points Show all puts up: not the unsure ones. */
export const shownPoints = (list: SermonPoint[]) => onlyPoints(list).filter((p) => !isFaint(p));

/** `pointUp` while every point is up together (Show all). */
export const ALL_POINTS = "\u0000all";

/** Between the points of a run-through, in its card's title and its edit box. */
export const POINTS_JOIN = " / ";

/** A sermon point as a slide. `point`: every output scripture goes to shows it too (output.tsx). */
export const pointSlideOf = (p: SermonPoint): Slide =>
  p.sermonTitle
    ? { kind: "text", point: true, sermonTitle: titleSlidePassages(p.sermonTitle.passages), label: p.label, lines: [{ verse: 0, text: p.title }], translation: "" }
    : p.points?.length
    ? { kind: "text", point: true, label: p.label, points: p.points.map((x) => ({ label: x.label, text: x.title })), lines: p.points.map((x) => ({ verse: 0, text: x.title })), translation: "" }
    : { kind: "text", point: true, label: p.label, heading: p.label, lines: [{ verse: 0, text: p.title }], translation: "" };

/** The time now (a function, so the console's handlers can read the clock). */
export const timeNow = () => Date.now();

/** A verse up for less than this when a point is heard is the point's verse, in the list of all points. */
export const POINT_SCRIPTURE_MS = 5 * 60_000;

/** Since a verse was last heard being read: a point heard now waits rather than cut the reading off. */
export const POINT_AFTER_READING_MS = 8_000;

/** Two references (by refKey) starting at the same verse: "Acts 19:2" and "Acts 19:2" picked again, or "Luke 11:13-54" and "Luke 11:13". */
export const sameStart = (a: string, b: string) => a.split(".").slice(0, 3).join(".") === b.split(".").slice(0, 3).join(".");


/** The same verse, however it was heard: named ("verse six": 6 to 6) or known by its words (6 alone). */
export const sameVerse = (a: VerseRef, b: VerseRef) => formatRef(a) === formatRef(b);

/**
 * What the AI said of a card, kept when its verse is heard again: its yes
 * always; its no until the verse is named, or heard more surely than when it
 * was asked. A verse named out loud is never folded away.
 */
export function lookKept(was: { look?: "yes" | "no"; confidence: number } | undefined, d: { confidence: number; kind: string }): "yes" | "no" | undefined {
  if (was?.look !== "no") return was?.look;
  return (d.kind === "quote" || d.kind === "paraphrase") && d.confidence <= was.confidence ? "no" : undefined;
}
