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

const norm = (s: string) => s.toLowerCase().replace(/[’']/g, "'").match(/[a-z0-9']+/g) ?? [];
function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/**
 * The AI's corrected title, taken only when the preacher plainly put the
 * wording right: the new title said word for word in the line, and either
 * the line says it's correcting ("not", "I said", "sorry"), or the new title
 * is the old one with misheard words swapped for sound-alikes ("detraction"
 * for "distraction") or words added at the end. Tried on past points
 * (2026-12-11), the AI also "fixed" points the preacher was only explaining
 * ("Set daily priorities", "The days are fleeting"): those stay as they were.
 */
export function acceptFix(oldTitle: string, newTitle: string, line: string): boolean {
  const o = norm(oldTitle);
  const n = norm(newTitle);
  const l = norm(line).join(" ");
  if (!n.length || !` ${l} `.includes(` ${n.join(" ")} `)) return false;
  if (CORRECTING.test(line)) return true;
  // Words added: the old title, in order, then up to a few more ("…lose respect" + "for God"), or a word slipped in.
  let i = 0;
  for (const w of n) if (i < o.length && w === o[i]) i++;
  if (i === o.length && n.length - o.length <= 3) return true;
  // Sound-alikes swapped, word for word.
  if (n.length !== o.length) return false;
  const swapped = n.map((w, k) => [o[k], w]).filter(([a, b]) => a !== b);
  return swapped.length > 0 && swapped.length <= 2 && swapped.every(([a, b]) => distance(a, b) <= Math.max(2, Math.ceil(Math.max(a.length, b.length) / 2)));
}
