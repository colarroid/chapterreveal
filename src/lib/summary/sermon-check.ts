// Before a transcript goes to the AI: is it long enough, and does it read like
// a sermon? Numbers from the first weeks' real services (November 2026): sermons
// run 36-44% common English words, 18-78 faith words per thousand, and almost
// never repeat a line. Songs repeat lines, and speech the transcriber couldn't
// follow has few common words.

/** Fewer words than this can't be a sermon: a sound check, a test, a short prayer. */
export const MIN_WORDS = 600;
const MIN_COMMON_SHARE = 0.25;
const MIN_FAITH_PER_THOUSAND = 5;
const MIN_DISTINCT_LINES = 0.85;

const COMMON = new Set(
  "the and to of a in that is you it for he we this be not have his they are with but was on as will what so my i".split(" "),
);
const FAITH = new Set("god jesus christ lord bible scripture verse chapter amen holy spirit faith prayer pray church word heaven grace".split(" "));

/** Why this isn't worth summarising, in words for the church, or null when it is. */
export function notASermon(transcript: string): string | null {
  const words = transcript.toLowerCase().split(/[^a-z']+/).filter(Boolean);
  if (words.length < MIN_WORDS) return `Too little was said for a sermon (${words.length} words).`;
  const common = words.filter((w) => COMMON.has(w)).length;
  if (common / words.length < MIN_COMMON_SHARE) return "The transcript doesn't read as clear speech, so it can't be summarised.";
  const lines = transcript.split("\n").map((l) => l.trim().toLowerCase()).filter(Boolean);
  if (new Set(lines).size / lines.length < MIN_DISTINCT_LINES) return "This is mostly repeated lines, like singing, not a sermon.";
  const faith = words.filter((w) => FAITH.has(w)).length;
  if ((faith / words.length) * 1000 < MIN_FAITH_PER_THOUSAND) return "This doesn't read like a sermon.";
  return null;
}

/** Churches trying ReedArk out don't get summaries until they've used it this much. */
export const SUMMARIES_FROM_HOURS = 4;

/**
 * Why this church doesn't get summaries, or null when it does. settings:
 * sermon_summaries false switches them off for a church (a demo church, say).
 */
export function summariesOff(settings: { sermon_summaries?: unknown } | null | undefined, audioSeconds: number): string | null {
  if (settings?.sermon_summaries === false) return "Sermon summaries are switched off for this church.";
  if (audioSeconds < SUMMARIES_FROM_HOURS * 3600) return `Sermon summaries start once your church has used ReedArk for ${SUMMARIES_FROM_HOURS} hours.`;
  return null;
}

// One sermon stopped and started, or two services the same day? The time apart
// settles the clear cases. Churches that hold several services often preach the
// same sermon again, so a second part repeating the first is a second service,
// however close. Everything between goes to the AI, with the end of one and the
// start of the other (sermon.ts).

/** Closer than this, the operator stopped and started again. */
export const SAME_SERMON_WITHIN_MS = 5 * 60_000;
/** Further apart than this, it's another service. */
export const NEW_SERVICE_AFTER_MS = 2 * 60 * 60_000;
/** Without an answer from the AI, closer than this counts as one sermon. */
export const ASSUME_SAME_WITHIN_MS = 30 * 60_000;

const PHRASE_WORDS = 8;
/** This share of the second part's phrases already said in the first: the sermon was preached again. */
const PREACHED_AGAIN_SHARE = 0.2;

const wordsOf = (text: string) => text.toLowerCase().split(/[^a-z']+/).filter(Boolean);

function phrases(words: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i + PHRASE_WORDS <= words.length; i++) out.push(words.slice(i, i + PHRASE_WORDS).join(" "));
  return out;
}

/** How much of `later` was already said, word for word, in `earlier` (0 to 1). */
export function repeatedShare(earlier: string, later: string): number {
  const seen = new Set(phrases(wordsOf(earlier)));
  const next = phrases(wordsOf(later));
  if (!next.length || !seen.size) return 0;
  return next.filter((p) => seen.has(p)).length / next.length;
}

export type JoinDecision = "same" | "different" | "ask";

/** What can be told about two services in a row without asking the AI. */
export function joinByRules(earlier: string, later: string, gapMs: number): JoinDecision {
  if (gapMs >= NEW_SERVICE_AFTER_MS) return "different";
  if (repeatedShare(earlier, later) >= PREACHED_AGAIN_SHARE) return "different";
  return gapMs <= SAME_SERMON_WITHIN_MS ? "same" : "ask";
}

/** The last or first words of a transcript, for the AI to compare. */
export const endOf = (text: string, count: number) => text.split(/\s+/).slice(-count).join(" ");
export const startOf = (text: string, count: number) => text.split(/\s+/).slice(0, count).join(" ");

export interface ServiceTimes {
  id: string;
  started_at: string;
  ended_at: string | null;
}

/** The services around `id` that `together` says belong to one sermon, in order. */
export async function partsAround(services: ServiceTimes[], id: string, together: (a: ServiceTimes, b: ServiceTimes) => Promise<boolean>): Promise<string[]> {
  const list = [...services].sort((a, b) => a.started_at.localeCompare(b.started_at));
  const at = list.findIndex((s) => s.id === id);
  if (at < 0) return [id];
  let from = at;
  while (from > 0 && (await together(list[from - 1], list[from]))) from--;
  let to = at;
  while (to < list.length - 1 && (await together(list[to], list[to + 1]))) to++;
  return list.slice(from, to + 1).map((s) => s.id);
}
