// Points a preacher numbers out loud: "Pillar number one, the world's
// pattern. Money as master." Heard from the finished sentences of the
// transcript; the words after each one go to the AI for a short title
// (api/sermons/point), and the operator puts it on screen.
//
// A real sermon (Hope Nation, 2026-11-08) said "Pillar number one" twice,
// "Pillar number five. No, pillar number four", and "The fifth is the
// renewed mind on ability", alongside asides like "number one, your father
// knows" and "the first one is for your tithe": all handled here or by the AI.

// The words preachers number their points with: "Pillar number one", "Key
// three", "the second nugget"… Each shows as itself ("Key 3"), except the
// plain ones ("the second thing"), which show as "Point". No book of the
// Bible here: "Mark one" or "Revelation one" is scripture, not a point.
const NOUNS = [
  "pillar", "point", "principle", "lesson", "key", "step", "truth", "secret", "reason", "law", "pointer", "nugget", "insight",
  "thing", "factor", "way", "rule", "habit", "sign", "area", "dimension", "level", "stage", "phase", "quality", "benefit",
  "mystery", "strategy", "instruction", "pillar", "fact",
];
const AS_POINT = new Set(["thing", "factor", "way", "area", "pointer", "dimension", "level", "stage", "phase", "quality", "benefit", "sign", "fact"]);
const NUMBERS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};
const ORDINALS: Record<string, number> = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12,
};
const ADVERBS: Record<string, number> = { firstly: 1, secondly: 2, thirdly: 3, fourthly: 4, fifthly: 5, sixthly: 6, seventhly: 7 };
const NOUN = `(${[...new Set(NOUNS)].join("|")})s?`;
const NUM = `(${Object.keys(NUMBERS).join("|")}|\\d{1,2})`;
const ORD = `(${Object.keys(ORDINALS).join("|")})`;
/** The start of a sentence, or of the stretch heard. */
const START = String.raw`(?:^|[.!?:;]\s+)`;

/** "Pillar number one", "point two", "principle 3". Not "at this point, one…". */
const NAMED = new RegExp(`(?<!\\b(?:this|that|a|which|what|some|any|every|no|turning|boiling|main)\\s+)\\b${NOUN}\\s+(?:number\\s+|no\\.?\\s+)?${NUM}\\b`, "gi");
/** "The third point", "my second principle", "the second thing". */
const ORDINAL = new RegExp(`\\b${ORD}\\s+${NOUN}\\b`, "gi");
/** "Number one, faith comes by hearing." Only starting a sentence: not "…an economy that number one, your father knows". */
const NUMBER_FIRST = new RegExp(`${START}number\\s+${NUM}\\b`, "gi");
/** "Firstly…", "Secondly…", starting a sentence. */
const ADVERB = new RegExp(`${START}(${Object.keys(ADVERBS).join("|")})\\b`, "gi");
/** "The fifth is…", once the preacher has started a series. */
const BARE = new RegExp(`\\bthe\\s+${ORD}\\s+(?:one\\s+)?is\\b`, "gi");
/**
 * "The second one, imaginations and arguments" (Hope Nation, 2026-11-15),
 * once a series has started: with the pause after it, as a signpost. Not
 * "the second one jumped inside", in a story (Harvesting Faith, same day).
 */
const ORDINAL_ONE = new RegExp(`\\bthe\\s+${ORD}\\s+one\\s*[,:]`, "gi");
/** "Lastly…", "Finally…", starting a sentence, once a series has started: the point after the last one. */
const LAST = new RegExp(`${START}(lastly|finally)\\b`, "gi");

/** How long to listen after the signpost for the point itself. */
export const POINT_WINDOW_MS = 8_000;
/**
 * After the window, a point still being said waits for its sentence to end,
 * up to this long after the signpost. A preacher said "So the third point…
 * says, you should… one tenth of your… earnings as offering to God." over
 * eleven seconds (Grace Assembly, 2026-11-09), and the title went up as
 * "You should give one tenth of your".
 */
export const POINT_MAX_MS = 20_000;
/** A sentence finished: it ends in a full stop, question or exclamation mark. */
const SENTENCE_END = /[.!?]["'’”)\]]*\s*$/;
/** Enough words to be sure the point was said, before the window ends early. */
const ENOUGH_WORDS = 45;
/** A series the preacher started this long ago no longer turns "the fifth is" into a point. */
const SERIES_MS = 45 * 60_000;
/** "No, pillar number four" this soon after a point went for its title takes that one back. */
const CORRECTION_MS = 20_000;
const CORRECTING = /^\W*(?:no|sorry|i mean|correction)\b/i;
/**
 * "The first point…" again this long after the last point: a new set of
 * points (a second speaker, or a new sermon in the same service), not a point
 * already shown. A test at Grace Assembly (2026-11-13) ran two talks in one
 * service, and the second one's first point was skipped as already done.
 */
export const RESTART_MS = 3 * 60_000;
/**
 * The offering's account numbers, read out in order ("The first account
 * number is for your tithe… The second is for our hope fund… And the third
 * is for the building projects", Hope Nation, 2026-11-15): for a minute
 * after talk of giving, a plain "the third is" isn't a point.
 */
const GIVING = /\b(?:accounts?|tithes?|offerings?|fund|funds|donations?|donate|bank|transfer|seed)\b/i;
const GIVING_MS = 60_000;

export interface HeardPoint {
  /** "Pillar 3". */
  label: string;
  series: string;
  number: number;
  /** The signpost and the words after it, for the AI. */
  text: string;
  /** Just the words after the signpost: the point as said, shown when the AI can't title it. */
  said: string;
  /**
   * The first of a new set of points (a second speaker): the console clears
   * the earlier ones once the AI confirms this is a point, so an aside that
   * only sounded like "point one" never wipes the list.
   */
  restart?: boolean;
}

interface Cue {
  series: string;
  number: number;
  /**
   * Said as a signpost ("Number one", "Pillar two", "the third point"). A
   * plain phrase ("the first thing…", "the third is…", "finally") counts
   * only as the next point of a series, and never starts one over: on
   * 2026-11-15 "the first thing in your mind" during prayer cleared Hope
   * Nation's points, and the offering's "the third is for the building
   * projects" went for a title.
   */
  strong: boolean;
  /** Where in the text the signpost starts. */
  start: number;
  /** Where in the text the point's own words start. */
  end: number;
}

const words = (text: string) => text.split(/\s+/).filter(Boolean);
const toNumber = (w: string) => NUMBERS[w.toLowerCase()] ?? ORDINALS[w.toLowerCase()] ?? Number(w);
const label = (series: string, n: number) => `${series[0].toUpperCase()}${series.slice(1)} ${n}`;
const seriesOf = (noun: string) => (AS_POINT.has(noun.toLowerCase()) ? "point" : noun.toLowerCase());

/**
 * The last numbered point signposted in a sentence, if any. `series` is
 * the word the preacher has been numbering with, and `lastNumber` the
 * last point heard, for "the fifth is…" and "finally…".
 */
export function findCue(text: string, series: string | null, lastNumber = 0): Cue | null {
  let found = null as Cue | null;
  const at = (s: string, n: number, end: number, start: number, strong = true) => {
    // A plain phrase, once points are being numbered, only as the next one.
    if (!strong && lastNumber > 0 && n !== lastNumber + 1) return;
    if (n >= 1 && n <= 12 && (!found || end > found.end)) found = { series: s, number: n, start, end, strong };
  };
  const plain = series ?? "point";
  // Plain words ("the first thing you need to know") are a point only when
  // the preacher isn't numbering with another word: inside "Pillar number
  // three", they're part of the pillar.
  const fits = (noun: string) => !AS_POINT.has(noun.toLowerCase()) || !series || series === "point";
  for (const m of text.matchAll(NAMED)) if (fits(m[1])) at(seriesOf(m[1]), toNumber(m[2]), m.index + m[0].length, m.index);
  for (const m of text.matchAll(ORDINAL)) if (fits(m[2])) at(seriesOf(m[2]), toNumber(m[1]), m.index + m[0].length, m.index, !AS_POINT.has(m[2].toLowerCase()));
  for (const m of text.matchAll(NUMBER_FIRST)) at(plain, toNumber(m[1]), m.index + m[0].length, m.index);
  for (const m of text.matchAll(ADVERB)) at(plain, ADVERBS[m[1].toLowerCase()], m.index + m[0].length, m.index);
  if (series) for (const m of text.matchAll(BARE)) at(series, toNumber(m[1]), m.index + m[0].length, m.index, false);
  if (series && lastNumber) for (const m of text.matchAll(ORDINAL_ONE)) at(series, toNumber(m[1]), m.index + m[0].length, m.index, false);
  if (series && lastNumber) for (const m of text.matchAll(LAST)) at(series, lastNumber + 1, m.index + m[0].length, m.index, false);
  return found;
}

/**
 * The point as said, for a row the AI couldn't title: its first sentence after
 * the signpost, without a leading "is" or comma, up to 20 words.
 */
export function pointWords(said: string): string {
  const first = said.replace(/^[\s,:;-]*(?:(?:is|are|was|says?)\b)?[\s,:;-]*/i, "").split(/(?<=[.!?])\s/)[0] ?? "";
  const w = words(first.replace(/[.!?]+$/, ""));
  const t = w.slice(0, 20).join(" ") + (w.length > 20 ? "…" : "");
  return t ? t[0].toUpperCase() + t.slice(1) : "";
}

export class PointTracker {
  private series: string | null = null;
  private seriesAt = 0;
  private lastNumber = 0;
  private done = new Set<string>();
  private open: { cue: Cue; at: number; words: string[]; said: string[]; ended: boolean } | null = null;
  private last: { key: string; label: string; at: number } | null = null;
  /** The point being heard starts a new set. */
  private restarting = false;
  /** When giving was last talked about. */
  private givingAt = -Infinity;

  constructor(
    private onPoint: (p: HeardPoint) => void,
    /** A point taken back by the preacher's correction, by its label. */
    private onTakeBack: (label: string) => void = () => {},
    /** A new set of points has begun: the ones before belong to the last speaker. */
    private onRestart: () => void = () => {},
  ) {}

  /** A new service: nothing carried over. */
  reset() {
    this.series = null;
    this.lastNumber = 0;
    this.done.clear();
    this.open = null;
    this.last = null;
    this.restarting = false;
  }

  /** A finished sentence of the transcript. */
  heard(text: string, now: number) {
    if (this.series && now - this.seriesAt > SERIES_MS) this.series = null;
    if (GIVING.test(text)) this.givingAt = now;
    let cue = findCue(text, this.series, this.lastNumber);
    if (cue && !cue.strong && now - this.givingAt < GIVING_MS) cue = null;
    // "Pillar number five." … "No, pillar number four.", after five already went.
    if (cue && !this.open && this.last && CORRECTING.test(text) && now - this.last.at < CORRECTION_MS && this.last.key !== `${cue.series}|${cue.number}`) {
      this.done.delete(this.last.key);
      this.onTakeBack(this.last.label);
      this.last = null;
    }
    if (cue) {
      const key = `${cue.series}|${cue.number}`;
      // Numbering from one again, minutes after the last point: start afresh.
      if (cue.number === 1 && cue.strong && this.done.has(key) && !this.open && this.last && now - this.last.at > RESTART_MS) {
        this.done.clear();
        this.series = null;
        this.lastNumber = 0;
        this.last = null;
        this.restarting = true;
        this.onRestart();
      }
      if (this.open && this.open.cue.series === cue.series && this.open.cue.number === cue.number) {
        // Said again straight away ("Pillar number one… Pillar number one, the world's pattern").
        this.add(text);
      } else if (!this.done.has(key)) {
        // A new point, or a correction of the one being heard ("five. No, pillar number four").
        this.series = cue.series;
        this.seriesAt = now;
        this.lastNumber = cue.number;
        // From the signpost on: what came before it in the sentence ("…to the
        // Lord. Alright? Now the second point is…") belongs to the last point.
        const before = text.slice(0, cue.start);
        const from = text.slice(Math.max(before.lastIndexOf(". "), before.lastIndexOf("? "), before.lastIndexOf("! ")) + 1).replace(/^[.!?:;\s]+/, "");
        this.open = { cue, at: now, words: words(from), said: words(text.slice(cue.end)), ended: SENTENCE_END.test(text) };
      } else if (this.open) {
        this.add(text);
      }
    } else if (this.open) {
      this.add(text);
    }
    this.tick(now);
  }

  /** More of the point being heard. */
  private add(text: string) {
    if (!this.open) return;
    this.open.words.push(...words(text));
    this.open.said.push(...words(text));
    this.open.ended = SENTENCE_END.test(text);
  }

  /** Call every second or so: a point goes for its title once enough has been said. */
  tick(now: number) {
    const o = this.open;
    if (!o) return;
    const waited = now - o.at;
    if (waited < POINT_WINDOW_MS && o.words.length < ENOUGH_WORDS) return;
    // Still mid-sentence: the point isn't finished yet.
    if (!o.ended && waited < POINT_MAX_MS && o.words.length < ENOUGH_WORDS) return;
    this.open = null;
    const key = `${o.cue.series}|${o.cue.number}`;
    this.done.add(key);
    this.last = { key, label: label(o.cue.series, o.cue.number), at: now };
    const restart = this.restarting;
    this.restarting = false;
    this.onPoint({ label: label(o.cue.series, o.cue.number), series: o.cue.series, number: o.cue.number, text: o.words.join(" ").trim(), said: o.said.join(" ").trim(), restart });
  }
}
