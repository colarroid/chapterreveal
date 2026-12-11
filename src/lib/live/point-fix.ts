// Is a line worth asking the AI about, as a correction of the point on the
// screen (lib/live/point-title.ts fixPointTitle)? Only for a minute after the
// point went up, and only a short line that repeats enough of its words, or
// says it's correcting something with one of them: most lines after a point
// explain it, and those cost nothing.

/** For this long after a point goes up, the preacher may put its wording right. */
export const FIX_WITHIN_MS = 60_000;
/** At most this many corrections asked about for one point. */
export const FIX_TRIES = 2;

const SMALL = new Set(["a", "an", "the", "and", "or", "of", "to", "in", "on", "is", "are", "be", "it", "we", "you", "your", "our", "his", "my", "for", "with", "that", "this", "as", "at", "by", "i", "he", "she", "they", "not", "no", "so"]);
const content = (s: string) => (s.toLowerCase().replace(/[’']/g, "'").match(/[a-z0-9']+/g) ?? []).filter((w) => !SMALL.has(w));
const CORRECTING = /\b(?:not|i said|i mean|sorry|correction|rather|instead)\b/i;

export function mayCorrect(title: string, line: string): boolean {
  const t = [...new Set(content(title))];
  const l = content(line);
  if (!t.length || !l.length || l.length > t.length + 10) return false;
  const has = new Set(l);
  const shared = t.filter((w) => has.has(w)).length;
  // Said again word for word: nothing to correct.
  if (shared === t.length && l.every((w) => t.includes(w))) return false;
  return shared / t.length >= 0.5 || (shared >= 1 && CORRECTING.test(line));
}
