// Auto mode: deciding, word by word, when a heard reference is safe to put
// straight on screen.
//
// Live transcripts grow a word at a time, so "Romans eight twenty eight"
// passes through "Romans eight twenty" on the way. Showing 8:20 for a moment
// would be a wrong verse on the big screen. A reference fires the moment it
// can no longer grow, and waits briefly when its last word still might.

import { intentShows, type ScriptureIntent } from "./scripture-intent";
import { refKey, type BibleShape, type Detection, type VerseRef } from "@/lib/scripture/parser";

/** Only clear citations go up without a click. */
export const AUTO_MIN_CONFIDENCE = 0.85;

/** A reference auto-shown once is not brought back by auto mode for this long. */
export const AUTO_REPEAT_MS = 20_000;

/**
 * For this long after auto mode puts a verse up, another verse in the same
 * chapter waits for the finished sentence. Half-heard words go wrong there
 * most: a real service showed Galatians 5:3 for "Galatians five twenty two",
 * and Philippians 4:18 for "Philippians four seven", while the right verse
 * was up. New books and chapters stay instant.
 */
export const SAME_CHAPTER_CARE_MS = 30_000;

/**
 * Passages named one after another are a list being announced, not read:
 * "Two scriptures I'm gonna be using is Romans twelve one to two… I'm also to
 * be using Matthew six twenty four to thirty four" (Hope Nation, 2026-11-08)
 * put both up in turn. Within this long of the passage up being named, another
 * book or chapter waits as a card; the first, which they read first, stays.
 */
export const LIST_MS = 15_000;
/**
 * One of a list goes up after all when the preacher goes straight on to say
 * its words, this soon after naming it (lib/live/read-along.ts, saysVerse).
 */
export const LISTED_SAID_MS = 20_000;

/** How long to wait for the next word when a reference might still grow. */
export const HOLD_MS = 250;

/**
 * After "twenty", "thirty"… the rest of the number often comes after a
 * breath ("Luke chapter nine verse twenty… three"), sometimes in the next
 * stretch of transcript. A real service showed Luke 9:20 and 14:20 for a
 * moment that way; a second covers the pause. Habitat, 2026-11-15: "Luke
 * nine forty… six" still showed 9:40 for a second at 1.4 s.
 */
export const HOLD_NUMBER_MS = 1800;

/**
 * "Six" is how "sixteen" starts, and the transcriber writes it that way for
 * a moment: "John three six" showed John 3:6 before 3:16 (Habitat,
 * 2026-11-05). These wait for the rest of the word: the next word heard
 * (then it goes up at once) or the finished line. 600 ms wasn't enough:
 * "so verse six" showed for a second before "sixteen" (Hope Nation,
 * 2026-11-22). The full wait only comes when the preacher stops on the
 * number, and then the finished line usually comes sooner.
 */
export const HOLD_TEEN_MS = 1500;
const TEEN_STEMS = new Set(["four", "six", "seven", "eight", "nine"]);
/**
 * "Seventeen" and "seventy" sound alike, and the transcriber settles on one
 * a moment after the other: "verse seventeen" went up as Luke 1:17 before
 * it became "seventy" (New Heritage, 2026-12-09). Stopped on one, where the
 * chapter has the other verse too, it waits like a teen stem.
 */
const TEEN_TY: Record<string, number> = { thirteen: 30, fourteen: 40, fifteen: 50, sixteen: 60, seventeen: 70, eighteen: 80, nineteen: 90 };

/**
 * Straight after auto mode puts a verse up, a different one from words still
 * being transcribed is most often the transcriber changing its mind ("Psalm
 * forty four verse three" went 44:3, then 4:4, then Isaiah 44:3 in three
 * seconds; Habitat, 2026-11-08). For this long it waits for the finished
 * sentence, whatever the book. Reading on into a range doesn't wait.
 */
export const SETTLE_MS = 3_000;
/** For this long after a verse goes up, the same chapter with only the end of its number ("eight" for fifty-eight) is the same verse said again. */
export const REPEAT_TAIL_MS = 15_000;

/** `next` is `up`'s chapter with a verse that's only the end of `up`'s number: 58 then 8, 127 then 27 or 7. */
export function repeatsTail(up: VerseRef, next: VerseRef): boolean {
  if (up.book !== next.book || up.chapter !== next.chapter || up.verseStart === undefined || next.verseStart === undefined) return false;
  if (next.verseEnd !== undefined && next.verseEnd !== next.verseStart) return false;
  // Only where a word can drop off the front: "fifty | eight", "one hundred | twenty seven".
  // (Eighteen is one word: 18 then 8 is a real move.)
  const a = up.verseStart;
  const b = next.verseStart;
  return (a >= 20 && b === a % 10 && b > 0) || (a >= 100 && b === a % 100 && b > 0);
}
const TENS = new Set(["twenty", "thirty", "forty", "fourty", "fifty", "sixty", "seventy", "eighty", "ninety", "hundred"]);

const lastWord = (text: string, d: Detection) => (text.slice(d.start, d.end).toLowerCase().match(/[a-z]+|\d+|[-,]/g) ?? []).pop() ?? "";

/** How long to hold a reference that readiness() said might still grow. */
export function holdMs(text: string, d: Detection): number {
  if (text.slice(d.end).trim()) return HOLD_MS;
  const last = lastWord(text, d);
  return TENS.has(last) ? HOLD_NUMBER_MS : TEEN_STEMS.has(last) || last in TEEN_TY || saidDigitByDigit(text, d) ? HOLD_TEEN_MS : HOLD_MS;
}

/**
 * "Psalm one one" may be Psalm 1:1, or "one one nine" (119) still being said,
 * digit by digit (tokenize.ts): at Hope Nation (2026-11-22) Psalm 1:1 went up
 * before the "nine". In Psalms, chapter one said as "one" with a units word
 * after it waits for the next word.
 */
function saidDigitByDigit(text: string, d: Detection): boolean {
  if (d.ref.chapter !== 1 || d.ref.book !== PSALMS) return false;
  const words = text.slice(d.start, d.end).toLowerCase().match(/[a-z]+|\d+/g) ?? [];
  const [a, b] = words.slice(-2);
  return a === "one" && (UNITS.has(b) || b === "zero" || b === "o" || b === "oh");
}
/** The book of Psalms (0-based): the only one with chapters over 99. */
const PSALMS = 18;

// Words after which the number is probably not finished: "twenty" (eight),
// "one hundred" (and nineteen), "verses 16 to" (18).
const GROWING = new Set([
  "twenty", "thirty", "forty", "fourty", "fifty", "sixty", "seventy", "eighty", "ninety",
  "hundred", "and", "to", "through", "thru", "till", "until", "verse", "verses", "chapter", "-", ",",
]);
const UNITS = new Set(["one", "two", "three", "four", "five", "six", "seven", "eight", "nine"]);

export type Readiness = "now" | "hold" | "never";

/**
 * From words still being transcribed, how long a reference must stay the
 * same before it goes up. On 2026-11-19 at City of Christ, acting on the
 * first version put Matthew 3:16, then 3:16-17, then 3:10-17 up in three
 * seconds; John 3:10 before 3:16; Acts 5:3-42 before 5:3-4. A finished
 * line goes up at once.
 */
export const STABLE_MS = 450;
/**
 * The same reference in the transcriber's next update, at least this long
 * after it was first heard: it has settled, and goes up then rather than at
 * the end of STABLE_MS. The transcriber revises within an update or two.
 */
export const CONFIRM_MS = 120;

/**
 * A verse said with no reference, recognised from its words
 * (verse-text.ts quoteConfidence): shown by itself only when "Clear", like
 * a reference. "Likely" stays a card: on 2026-11-19 at City of Christ,
 * shown by itself, half of them were wrong ("Holy Spirit has a will" put up
 * Ephesians 4:30, "So he prayed to the Father" Nehemiah 2:4).
 *
 * Put in the preacher's own words (lib/live/paraphrase.ts): the AI names a
 * verse only when it's sure, and every one checked was right (35 of 35
 * over past services), so it goes up by itself. Neither goes over a verse
 * that's still being read (fire, below).
 */
export const AUTO_PARAPHRASE_CONFIDENCE = 0.7;
/** From this sure, a reference is offered as a card (the cards' "Likely"). */
const CARD_CONFIDENCE = 0.6;
/**
 * Words said longer ago than this, reaching the console only now: what was
 * said while the connection was down, sent when it came back. A verse in
 * them is a card, never put up by itself: the preacher has moved on. At Hope
 * Nation (2026-11-22) Romans 15:18 went up 62 s after it was said, and
 * Romans 15:26 28 s after.
 */
export const LATE_MS = 8_000;

/** Whether a detection may be shown without the operator. */
/**
 * A chapter on its own scores 0.55 (a number after a book's name is often
 * something else); asked for ("help me go there, Philippians two") it's
 * clear what's meant, and it goes up at verse 1.
 */
export const AUTO_CHAPTER_ASKED_CONFIDENCE = 0.5;

export function eligible(d: Detection): boolean {
  if (d.ref.verseStart === undefined) return !!d.asked && d.kind === "explicit" && d.confidence >= AUTO_CHAPTER_ASKED_CONFIDENCE;
  const min = d.kind === "paraphrase" ? AUTO_PARAPHRASE_CONFIDENCE : AUTO_MIN_CONFIDENCE;
  return d.confidence >= min;
}

/**
 * "now" when the reference is complete, "hold" when its last word could
 * still be extended by the next one, "never" when it is not auto material.
 * `text` is the transcript the detection came from; `final` is true when the
 * transcriber will not add to it.
 */
export function readiness(text: string, d: Detection, bible: BibleShape, final: boolean): Readiness {
  if (!eligible(d)) return "never";
  const after = text.slice(d.end).trim();
  // A stretch that ended on "twenty": the next stretch may finish the number
  // (it carries these words over), so even a final waits for it briefly.
  if (final) return !after && TENS.has(lastWord(text, d)) ? "hold" : "now";

  // Something else was said after it, so the reference stopped growing.
  // ("and", "to" or a comma right after it can still start a range or list.)
  if (after && !/^(?:(?:and|to|through|thru|till|until)\b|[-,–—])/i.test(after)) return "now";

  const words = text.slice(d.start, d.end).toLowerCase().match(/[a-z]+|\d+|[-,]/g) ?? [];
  const last = words[words.length - 1] ?? "";
  if (GROWING.has(last) || after) return "hold";

  // "verse one" might be "verse one hundred and five", but only where a
  // chapter has that many verses (Psalm 119).
  const v = d.ref.verseEnd ?? d.ref.verseStart!;
  if (UNITS.has(last) && v < 10 && bible.verses(d.ref.book, d.ref.chapter) >= 100) return "hold";
  // "six" might be "sixteen", where the chapter has that verse.
  if (TEEN_STEMS.has(last) && v < 10 && bible.verses(d.ref.book, d.ref.chapter) >= v + 10) return "hold";
  // "seventeen" might be "seventy", where the chapter has that verse.
  if (last in TEEN_TY && bible.verses(d.ref.book, d.ref.chapter) >= TEEN_TY[last]) return "hold";
  // "Psalm one one" might be "one one nine".
  if (saidDigitByDigit(text, d)) return "hold";

  // Digits from the transcriber ("3:16") arrive whole.
  return "now";
}

// ---------------------------------------------------------------------------
// The decision itself, kept out of the console so it can be tested on the
// sequences of partial transcripts a real service produces.

/** What the console has on the screen now, if anything. */
export interface OnScreen {
  key: string;
  ref: VerseRef;
}

/**
 * After the operator puts a verse up by hand, a verse recognised from its
 * words (not named) doesn't move the screen for this long: the two would
 * take turns (Habitat, 2026-11-15, Matthew 18:1-4).
 */
export const HAND_HOLD_MS = 10_000;

/**
 * A verse recognised from its words (a quote, or one in the preacher's own
 * words) that the operator took down this soon after Auto put it up: they
 * didn't want it on the screen.
 */
export const QUICK_TAKEDOWN_MS = 15_000;
/**
 * After this many quick take-downs in a service, quotes and paraphrases stay
 * cards for the rest of it: the church shows verses when they're named, not
 * every one the preacher quotes in passing. At The Hope Nation Church
 * (2026-11-29) 13 of 27 went up and were taken down within 5 to 7 seconds,
 * nearly all the right verse; other churches kept theirs.
 */
export const TAKEDOWNS_BEFORE_CARDS = 2;
/** A quote at most this many verses after the one up is the passage being read on, not one quoted in passing. */
const READ_ON_REACH = 5;

/**
 * The operator putting this many quote or paraphrase cards up by hand while
 * they're cards (as above) means the church wants them shown after all: Auto
 * puts them up again. At SOGIZ (2026-11-29) quotes became cards after an hour
 * in which the operator went on to put four of them up by hand.
 */
export const HAND_SHOWN_TO_RESUME = 2;

/** Counts the operator's quick take-downs of recognised verses, for one service. */
export class TakeDowns {
  private count = 0;
  private byHand = 0;
  private service: string | null = null;

  private forService(service: string | null) {
    if (service === this.service) return;
    this.service = service;
    this.count = 0;
    this.byHand = 0;
  }

  /** Auto's pick (`kind`, up for `upMs`) replaced or cleared by the operator. */
  record(service: string | null, kind: Detection["kind"] | undefined, upMs: number) {
    this.forService(service);
    if ((kind === "quote" || kind === "paraphrase") && upMs <= QUICK_TAKEDOWN_MS) this.count++;
  }

  /** A card of `kind` put up by the operator: two quotes so, while they're cards, and Auto shows them again. */
  shownByHand(service: string | null, kind: Detection["kind"] | undefined) {
    this.forService(service);
    if ((kind !== "quote" && kind !== "paraphrase") || this.count < TAKEDOWNS_BEFORE_CARDS) return;
    if (++this.byHand >= HAND_SHOWN_TO_RESUME) {
      this.count = 0;
      this.byHand = 0;
    }
  }

  /** Whether quotes and paraphrases are cards for the rest of `service`. */
  cardsOnly(service: string | null): boolean {
    return service === this.service && this.count >= TAKEDOWNS_BEFORE_CARDS;
  }
}

export interface AutoShowOptions {
  /** What is on screen now, as the console knows it (by any route). */
  current: () => OnScreen | null;
  /** When the operator last put a verse up by hand (Date.now()), if ever. */
  handAt?: () => number;
  /** Whether the words heard say this verse (one of a list, then quoted). */
  says?: (ref: VerseRef, heard: string) => boolean;
  /** Whether the verse up is being read aloud now: then a new passage is a new turn, not a list. */
  reading?: () => boolean;
  /** The verse on screen is being read right now (its words heard in the last few seconds). */
  readingNow?: () => boolean;
  /** Quotes and paraphrases stay cards: the operator has been taking them down (TakeDowns). */
  quotesAsCards?: () => boolean;
  /** The service is in prayer now (lib/live/prayer.ts): verses quoted or put in other words stay cards; one named goes up. */
  inPrayer?: () => boolean;
  /**
   * What Auto did with a reference, for the service's record
   * (auto_decisions): shown, held (and why), or left as a card (not sure
   * enough to go up by itself). From finished lines and waits that ran out,
   * not every partial.
   */
  onDecision?: (d: Detection, outcome: "shown" | "held" | "card", reason?: string) => void;
  /**
   * What the preacher means by a passage they name (lib/live/scripture-intent.ts):
   * talked about or compared, it stays a card. `final`: the line is finished.
   */
  intent?: (d: Detection, text: string, final: boolean) => ScriptureIntent;
  /**
   * Put a heard reference on the screen. `heardAt` is performance.now() when
   * the words arrived. False when the console let it pass (a verse read
   * again within a range being read along): it isn't remembered as shown.
   */
  show: (d: Detection, lagMs: number, heardAt: number) => boolean | void;
  now?: () => number;
}

/** "John 3:16" then "to 18": the same verse, read on into a range. */
function widens(cur: OnScreen | null, d: Detection): boolean {
  return (
    !!cur &&
    cur.ref.book === d.ref.book &&
    cur.ref.chapter === d.ref.chapter &&
    cur.ref.verseStart === d.ref.verseStart &&
    (d.ref.verseEnd ?? 0) > (cur.ref.verseEnd ?? cur.ref.verseStart ?? 0)
  );
}

/**
 * Takes every detection as it is heard and decides which go to the screen
 * without a click: only clear citations, once they can no longer grow, not
 * what is already up, and not what the operator just cleared or stepped
 * past (unless the preacher widens it: "John 3:16" then "to 18").
 */
export class AutoShow {
  private hold: ReturnType<typeof setTimeout> | null = null;
  /** The reference the hold is for, and since when. */
  private waiting: string | null = null;
  private waitingSince = 0;
  /** When each reference last went up by itself. */
  private recent = new Map<string, number>();
  /** What auto mode itself last put up, and when. */
  private mine: { key: string; at: number } | null = null;
  /** When the passage auto mode put up was last named, for telling a list from a turn to the next passage. */
  private named = 0;
  /** Named as one of a list, so left as cards, latest first. */
  private listed: { d: Detection; at: number }[] = [];
  /** Verses the reader has gone on from, and when: their last words are still being heard. */
  private readPast = new Map<string, number>();
  private now: () => number;

  constructor(
    private bible: BibleShape,
    private opts: AutoShowOptions,
  ) {
    this.now = opts.now ?? Date.now;
  }

  /** The newest detections from one piece of transcript, partial or final. */
  heard(dets: Detection[], text: string, final: boolean, lagMs: number, heardAt: number): void {
    if (lagMs > LATE_MS) {
      if (final) for (const x of dets) if (x.ref.verseStart !== undefined && x.confidence >= CARD_CONFIDENCE) this.opts.onDecision?.(x, "card", `said ${Math.round(lagMs / 1000)} s ago`);
      return;
    }
    // A verse in the preacher's own words comes from the AI a moment after
    // its line: it leaves a reference still being said alone.
    // (So does a Likely verse the AI has just confirmed, lib/live/verify.ts.)
    // A chapter asked for goes up at verse 1 at once, while the preacher
    // finds the verse; the verse said next moves it on. Not when the same
    // line names the verse too ("Second Samuel chapter five. We'll be reading
    // from verse one to twelve").
    const asked = final ? dets.findLast((x) => x.asked && x.ref.verseStart === undefined && eligible(x)) : undefined;
    if (asked && !dets.some((x) => x.ref.verseStart !== undefined && x.ref.book === asked.ref.book && x.ref.chapter === asked.ref.chapter)) {
      this.fire(asked, lagMs, heardAt);
      return;
    }
    dets = dets.filter((x) => !(x.asked && x.ref.verseStart === undefined));
    const paraphrase = dets.length > 0 && dets.every((x) => x.kind === "paraphrase" || x.checked);
    const cur = this.opts.current();
    if (cur && cur.key === this.mine?.key && dets.some((x) => refKey(x.ref) === cur.key)) this.named = this.now();
    const candidates = dets.filter(eligible);
    const d = candidates[candidates.length - 1];
    // A verse heard but not sure enough to go up by itself: a card.
    if (final && !d) for (const x of dets) if (x.ref.verseStart !== undefined && x.confidence >= CARD_CONFIDENCE) this.opts.onDecision?.(x, "card", x.kind === "quote" ? "Likely" : `${Math.round(x.confidence * 100)}%`);
    // A verse number heard by this computer's own model, offline: the operator checks it first (Detection.offline).
    if (d?.offline) {
      if (final) this.opts.onDecision?.(d, "held", "heard offline: check before showing");
      if (!paraphrase) this.cancel();
      return;
    }
    // Named to talk about, not to read ("the Bible says in Proverbs 3:5 that we should trust in the Lord"): a card.
    const intent = d && (d.kind === "explicit" || d.kind === "followup") ? this.opts.intent?.(d, text, final) : undefined;
    if (d && intent && !intentShows(intent)) {
      if (final) this.opts.onDecision?.(d, "held", intent === "compare" ? "compared with another passage" : "talked about, not read");
      if (!paraphrase) this.cancel();
      return;
    }
    // Never a wait for it: the intent is read from what's been heard by the time the reference is ready.
    const r = d && (final || !this.mightBeMisheard(d)) ? readiness(text, d, this.bible, final) : "never";
    if (r === "never" || !d) {
      // Newer words replace any reference we were waiting on.
      if (!paraphrase) this.cancel();
      return;
    }
    const key = refKey(d.ref);
    // Words still being transcribed get revised ("sixteen" becomes "ten to
    // seventeen", "three to forty" becomes "three to four"): from them, a
    // reference goes up once it has stayed the same for a moment. The same
    // one heard again keeps its place in the wait; another one starts it over.
    if (!final && r === "now") {
      if (this.hold && this.waiting === key) {
        // Heard the same in the transcriber's next update: settled. Up now,
        // not at the end of the wait (speed is the point: usually 150-250 ms).
        if (this.now() - this.waitingSince >= CONFIRM_MS) {
          this.cancel();
          this.fire(d, lagMs, heardAt);
        }
        return;
      }
      if (!paraphrase) this.cancel();
      this.waiting = key;
      this.waitingSince = this.now();
      this.hold = setTimeout(() => this.fire(d, lagMs, heardAt), STABLE_MS);
      return;
    }
    if (!paraphrase) this.cancel();
    // (A paraphrase never waits: it would leave a reference's wait behind it.)
    if (r === "now" || paraphrase) this.fire(d, lagMs, heardAt);
    else {
      this.waiting = key;
      this.hold = setTimeout(() => this.fire(d, lagMs, heardAt), Math.max(holdMs(text, d), final ? 0 : STABLE_MS));
    }
  }

  /** What's being said now (the last line and the line so far): one of a list goes up once its own words are said. */
  listen(text: string, lagMs: number, heardAt: number): void {
    if (!this.listed.length || lagMs > LATE_MS) return;
    this.listed = this.listed.filter((x) => this.now() - x.at < LISTED_SAID_MS);
    const said = this.listed.find((x) => this.opts.says?.(x.d.ref, text));
    if (!said) return;
    this.listed = [];
    // Not the next of the list any more.
    this.named = -Infinity;
    this.fire(said.d, lagMs, heardAt);
  }

  /** The reader went on from one verse to the next, and the console followed (ReadOn): the same as putting it up. */
  wentOn(from: string, to: string): void {
    this.readPast.set(from, this.now());
    this.mine = { key: to, at: this.now() };
    this.named = -Infinity;
  }

  /** Forgets a reference waiting on its next word (Auto switched off, the service ended). */
  cancel(): void {
    if (this.hold) clearTimeout(this.hold);
    this.hold = null;
    this.waiting = null;
  }

  /**
   * Half-heard, another verse in the chapter auto mode just put up: likely a
   * word or two misheard ("five twenty two" as "five three"), so it waits
   * for the finished sentence. Reading on into a range doesn't wait.
   */
  private mightBeMisheard(d: Detection): boolean {
    const cur = this.opts.current();
    if (!cur || !this.mine || cur.key !== this.mine.key || this.now() - this.mine.at >= SAME_CHAPTER_CARE_MS) return false;
    if (refKey(d.ref) === cur.key || widens(cur, d)) return false;
    // Just up: anything else half-heard waits, whatever the book.
    if (this.now() - this.mine.at < SETTLE_MS) return true;
    return cur.ref.book === d.ref.book && cur.ref.chapter === d.ref.chapter;
  }

  private fire(d: Detection, lagMs: number, heardAt: number) {
    this.hold = null;
    this.waiting = null;
    const held = (reason: string) => this.opts.onDecision?.(d, "held", reason);
    if ((d.kind === "quote" || d.kind === "paraphrase" || d.checked) && this.now() - (this.opts.handAt?.() ?? 0) < HAND_HOLD_MS) return held("operator just picked one");
    // Not one read on from the verse that's up: Matthew 4:18 was up and 19, 21 and 22, read on from it, were
    // held for quotes the operator had taken down an hour before (The Hope Nation Church, 2026-12-27).
    const up = this.opts.current()?.ref;
    const ahead = up && d.ref.verseStart !== undefined ? d.ref.verseStart - (up.verseEnd ?? up.verseStart ?? 0) : 0;
    const readHere = d.kind === "quote" && up?.book === d.ref.book && up.chapter === d.ref.chapter && ahead > 0 && ahead <= READ_ON_REACH;
    if ((d.kind === "quote" || d.kind === "paraphrase") && !readHere && this.opts.quotesAsCards?.()) return held("operator takes these down");
    // Prayer quotes scripture all the time; the operator puts one up if it's
    // wanted. A verse named in full is a reading ("Psalm one thirty two verse
    // fifteen says…" between prayers at Habitat's prayer meetings): it goes up.
    // (So does "Verse eighteen?" asked for just after a prayer, once the AI agrees: Matthew 28:18 never went up, New Heritage, 2026-12-31.)
    if ((d.kind === "quote" || d.kind === "paraphrase") && this.opts.inPrayer?.()) return held("prayer");
    // Less than clear: not over the verse on screen while it's still being read.
    if ((d.confidence < AUTO_MIN_CONFIDENCE || d.checked) && this.opts.readingNow?.()) return held("a verse is being read");
    const key = refKey(d.ref);
    const cur = this.opts.current();
    if (cur?.key === key) return;
    // The end of the verse just read, still being heard as the next goes up. (Named, "verse four again", it goes back.)
    const past = this.readPast.get(key);
    if ((d.kind === "quote" || d.kind === "paraphrase") && past !== undefined && this.now() - past < AUTO_REPEAT_MS) return held("just read");
    // The verse described, found in the chapter asked for: only while that chapter is up, as auto mode put it.
    if (d.inChapterUp && !(cur && cur.key === this.mine?.key && cur.ref.book === d.ref.book && cur.ref.chapter === d.ref.chapter)) return held("the chapter isn't up");
    // A chapter asked for while a verse of it is up: already there.
    if (d.ref.verseStart === undefined && cur && cur.ref.book === d.ref.book && cur.ref.chapter === d.ref.chapter) return;
    // Don't bring back something the operator just cleared or stepped past.
    // When what's up is auto mode's own pick, nobody moved away from the
    // earlier one: putting it back corrects a misheard verse.
    const ownPick = !!cur && cur.key === this.mine?.key;
    // The verse just put up, said again with the start of its number lost
    // ("John chapter eight verse fifty eight. John chapter eight verse…
    // eight": John 8:8 went up for a moment at City of Christ, 2026-11-19).
    if (ownPick && this.mine && this.now() - this.mine.at < REPEAT_TAIL_MS && repeatsTail(cur.ref, d.ref)) return held("the verse up, said again");
    // Another passage named straight after the one up, before any of it was
    // read: a list. It waits as a card. Unless the preacher said it to
    // correct the one up ("Luke fourteen one… Matthew, I beg your pardon,
    // Matthew eighteen", Habitat, 2026-11-15): then it replaces it at once.
    // (A verse said with no reference isn't a list being announced.)
    const unnamed = d.kind === "quote" || d.kind === "paraphrase";
    if (!d.correction && !unnamed && ownPick && this.now() - this.named < LIST_MS && (cur.ref.book !== d.ref.book || cur.ref.chapter !== d.ref.chapter) && !this.opts.reading?.()) {
      if (d.ref.verseStart !== undefined) this.listed = [{ d, at: this.now() }, ...this.listed.filter((x) => refKey(x.d.ref) !== key)].slice(0, 4);
      return held("a list being announced");
    }
    const last = this.recent.get(key);
    if (!d.correction && !widens(cur, d) && !ownPick && last !== undefined && this.now() - last < AUTO_REPEAT_MS) return held("shown moments ago");
    // Remembered only if it went up: one the console let pass mustn't stop
    // "go back to verse three" a few seconds later.
    if (this.opts.show(d, lagMs, heardAt) !== false) {
      this.recent.set(key, this.now());
      this.listed = this.listed.filter((x) => refKey(x.d.ref) !== key);
      this.mine = { key, at: this.now() };
      // A chapter put up while the preacher finds the verse isn't the first of a list.
      this.named = d.ref.verseStart === undefined ? -Infinity : this.now();
      this.opts.onDecision?.(d, "shown");
    } else held("the console let it pass");
  }
}
