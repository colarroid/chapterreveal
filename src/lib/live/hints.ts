// The words the transcriber is told to expect, kept inside what it takes.
//
// It takes 500 "tokens" (pieces of words) in all, and past that refuses the
// connection outright (developers.deepgram.com/docs/keyterm); it doesn't say
// how it counts them. The Bible list alone (scripture/books.ts, about 900
// letters) has always been let in. With a day's passages or tonight's songs
// added on top, up to 1,400 letters, it was refused: 20 drops at 5 churches
// from 9 to 20 December 2026, each over the moment the extra words were left
// off, each about 7 seconds unheard. So the whole is now never more than the
// Bible list alone. Other languages count double: their words break into more
// pieces ("Arabataribiti") than English ones.

const TERM_RE = /^[\p{L}\p{N}' -]{2,40}$/u;
const MAX_TERMS = 80;
/** All the hints together, by weight: a little under the Bible list's own. */
export const HINTS_WEIGHT = 850;
/** Names of translations keep at least this much, however many songs there are. */
const LAST_KEEPS = 90;

/** Letters, twice over for a word that isn't plain English (accents, Igbo and Yoruba spellings). */
export function weightOf(term: string): number {
  return term.split(" ").reduce((n, w) => n + w.length * (/[^\x00-\x7F]/.test(w) || /(?:gb|kp|nw|ny|nk|mb|ngb)/i.test(w) || /[aiou]$/i.test(w) ? 2 : 1), 0);
}

const clean = (raw: unknown): string[] =>
  Array.isArray(raw) ? [...new Set(raw.filter((t): t is string => typeof t === "string").map((t) => t.replace(/\s+/g, " ").trim()).filter((t) => TERM_RE.test(t)))] : [];

/**
 * The hints to send: `first` always (the Bible's books), then the console's
 * own (the day's passages, tonight's songs: from the browser, so checked),
 * then `last` (names of translations) in what room is left.
 */
export function fitHints(first: string[], own: unknown, last: string[]): string[] {
  const out = new Set(first);
  let weight = first.reduce((n, t) => n + weightOf(t), 0);
  const add = (terms: string[], upTo: number, max = Infinity) => {
    let n = 0;
    for (const t of terms) {
      if (n >= max) break;
      const w = weightOf(t);
      if (out.has(t) || weight + w > upTo) continue;
      out.add(t);
      weight += w;
      n++;
    }
  };
  add(clean(own), HINTS_WEIGHT - (last.length ? LAST_KEEPS : 0), MAX_TERMS);
  add(last, HINTS_WEIGHT);
  return [...out];
}
