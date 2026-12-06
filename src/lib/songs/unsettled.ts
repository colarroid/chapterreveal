// Words heard during singing that never became a finished line. Over music
// the transcriber often shows words as it goes and then gives the line up
// (an empty final), and only finished lines were ever kept: on 28 services,
// no words at all in the 90 s before 69% of operators' next-card moves
// (2026-12-06). These are kept too (song_detections, kind 'unsettled'), to
// see what was nearly heard.

const wordsOf = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}']+/u).filter(Boolean);

/** Whether two in-progress readings are the same line, revised: most of the shorter one's words are in the other. */
export function sameLine(a: string, b: string): boolean {
  const [x, y] = [wordsOf(a), wordsOf(b)];
  const [short, long] = x.length <= y.length ? [x, new Set(y)] : [y, new Set(x)];
  if (!short.length) return true;
  return short.filter((w) => long.has(w)).length / short.length >= 0.5;
}

/**
 * Fed every reading as it comes. Gives back a line that was being read and
 * then dropped (a new line started without it finishing), if it had at
 * least two words.
 */
export class Unsettled {
  private reading = "";
  hear(text: string, final: boolean): string | null {
    if (final) {
      this.reading = "";
      return null;
    }
    const t = text.trim();
    if (!t) return null;
    const dropped = this.reading && !sameLine(this.reading, t) ? this.reading : null;
    this.reading = t;
    return dropped && wordsOf(dropped).length >= 2 ? dropped : null;
  }
}
