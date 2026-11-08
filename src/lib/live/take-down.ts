// Taking a verse off the screen on its own, so John 3:16 doesn't sit on the
// projector for the next twenty minutes of the sermon.
//
// "When the preacher moves on": the verse stays up while it is being read
// (the words heard match the words on screen) or taught on (its words keep
// coming up, or it is named again), and comes off a set time after that
// stops. Reading it again, or the next verse, starts the wait again. Silence counts as moving on. "After a set time" ignores the
// reading. Either way only the words go; the background stays (Esc).

import { phrasesOf, verseWords } from "@/lib/scripture/verse-text";

export type TakeDownMode = "moves_on" | "time" | "manual";

export interface TakeDown {
  mode: TakeDownMode;
  /** How long after the reading (or the showing) the words come off. */
  seconds: number;
}

// 60 s, not 45: at SOGIZ (2026-11-08) Acts 20:35 came off four times while the
// preacher was still teaching on it, and the operator put it back each time.
export const DEFAULT_TAKE_DOWN: TakeDown = { mode: "moves_on", seconds: 60 };
export const TAKE_DOWN_MIN = 10;
export const TAKE_DOWN_MAX = 600;

export const TAKE_DOWN_MODES: { value: TakeDownMode; label: string; hint: string }[] = [
  { value: "moves_on", label: "When the preacher moves on", hint: "Stays up while it's read" },
  { value: "time", label: "After a set time", hint: "From when it goes up" },
  { value: "manual", label: "Only when the operator clears it", hint: "Esc" },
];

/** The church's choice from its settings, with anything missing or odd set to the default. */
export function cleanTakeDown(settings: { take_down?: unknown; take_down_seconds?: unknown } | null | undefined): TakeDown {
  const mode = TAKE_DOWN_MODES.some((m) => m.value === settings?.take_down) ? (settings!.take_down as TakeDownMode) : DEFAULT_TAKE_DOWN.mode;
  const n = Number(settings?.take_down_seconds);
  const seconds = Number.isFinite(n) && n > 0 ? Math.round(Math.min(TAKE_DOWN_MAX, Math.max(TAKE_DOWN_MIN, n))) : DEFAULT_TAKE_DOWN.seconds;
  return { mode, seconds };
}

/** How many of the latest words are compared with the verse. */
const RECENT_WORDS = 30;
/**
 * Phrases in common before it counts as reading. One shared phrase can be
 * chance ("of the lord", "and he said"); two in the last few seconds of
 * speech is the verse being read.
 */
const READING_PHRASES = 2;

/** The verse's phrases, built once when it goes up. */
export const versePhrases = (lines: { text: string }[]): Set<number> => new Set(phrasesOf(lines.map((l) => l.text).join(" ")));

/** Whether the latest words heard are the verse on screen being read. */
export function isReading(verse: Set<number>, heard: string): boolean {
  if (!verse.size) return false;
  const recent = heard.trim().split(/\s+/).slice(-RECENT_WORDS).join(" ");
  let shared = 0;
  for (const p of new Set(phrasesOf(recent))) if (verse.has(p) && ++shared >= READING_PHRASES) return true;
  return false;
}

// Words too common in sermons to say the verse is still the subject.
// ("give" is not one: at SOGIZ, Acts 20:35 was taught as "check your giving".)
const COMMON = new Set(
  ("unto shall that this with have they them their there which what when were will your from said says into upon also then than thee thou thy hath doth "
    + "lord jesus christ gods lords father spirit people because about know just like going come came would could should things thing").split(" "),
);
/**
 * One form for a word's family, so the preacher's "giving", "receiving",
 * "blessing" match the verse's "give", "receive", "blessed".
 */
export function stem(w: string): string {
  for (const end of ["ing", "ed", "es", "e", "s"]) if (w.length - end.length >= 3 && w.endsWith(end)) return w.slice(0, -end.length);
  return w;
}
/** How many of the verse's own words, in the latest words, mean it is still being taught on. */
const TALK_WORDS = 2;
/**
 * Teaching on a verse keeps it up only so long after it was last read or
 * named: its words can carry on into the next point.
 */
export const TALK_MAX_MS = 8 * 60_000;

/** The verse's own words worth listening for ("blessed", "receive"), built once when it goes up. */
export const verseKeywords = (lines: { text: string }[]): Set<string> =>
  new Set(verseWords(lines.map((l) => l.text).join(" ")).filter((w) => w.length >= 4 && !COMMON.has(w)).map(stem));

/** Whether the latest words keep coming back to the verse on screen: "it is more blessed to… you are blessed when you support the weak". */
export function isTalkedAbout(keywords: Set<string>, heard: string): boolean {
  if (!keywords.size) return false;
  const seen = new Set<string>();
  for (const w of verseWords(heard).slice(-RECENT_WORDS).map(stem)) if (keywords.has(w) && seen.add(w).size >= TALK_WORDS) return true;
  return false;
}

/** The words on screen as take-down follows them: when they went up, were read, named again, talked about. */
export interface OnScreenTimes {
  since: number;
  readAt: number;
  namedAt: number;
  talkedAt: number;
}

/** When the take-down wait started: the last time the verse up was still the subject. */
export function waitingSince(t: OnScreenTimes, mode: TakeDownMode): number {
  if (mode !== "moves_on") return t.since;
  const anchor = Math.max(t.since, t.readAt, t.namedAt);
  return t.talkedAt - anchor < TALK_MAX_MS ? Math.max(anchor, t.talkedAt) : anchor;
}

/**
 * The operator putting a verse back this soon after it came off by itself
 * means it came off too early: it stays up (Keep up) until the next verse.
 * At SOGIZ (2026-11-08) verses were put back 13 times.
 */
export const PUT_BACK_MS = 3 * 60_000;

/** After a verse came off by itself, how long "look at the screen" brings it back. */
export const BRING_BACK_MS = 5 * 60_000;

// The preacher pointing people at the screen, or asking where the verse
// went. At a real service the verse came off while the ushers collected the
// offering; the preacher came back to it with "Where is this, sir?… Can you
// look at screen?" and waited two minutes for it.
const SCREEN_CUES = [
  /\blook(?:ing)? at (?:the |your |that |this |our )?screens?\b/i,
  /\b(?:on|at) (?:the|your|that|this|our) screens?\b/i,
  /\bwhere (?:is|has) (?:it|this|that|the (?:verse|scripture|bible verse))(?: gone)?\b/i,
  /\b(?:is|it's|its|it is) not (?:showing|shown|on (?:the )?screen)\b/i,
  /\b(?:put|bring|show) (?:it|that|the verse|the scripture) (?:back|up|again)\b/i,
];

/** Whether the words ask for the verse back on the screen. */
export function asksForScreen(text: string): boolean {
  return SCREEN_CUES.some((re) => re.test(text));
}
