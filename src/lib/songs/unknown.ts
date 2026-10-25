// A song being sung that isn't in ReedArk: lines heard during worship that
// match no song, for long enough, and repeating themselves the way singing
// does (a chorus comes back; a pastor talking rarely says the same phrase
// again). The console then offers to add it, with the words heard so far.
//
// At a real service, "Jesus is here to turn things right… sooner or later
// it will turn" went by unmatched for a minute, and nobody could put it up.

/** Unmatched lines older than this are forgotten. */
export const UNKNOWN_WINDOW_MS = 3 * 60_000;
/** At least this many unmatched lines… */
export const UNKNOWN_LINES = 4;
/** …with this many different phrases each heard in two or more of them. */
export const UNKNOWN_REPEATS = 3;
/** A top match scoring under this is no real match. */
export const WEAK_SCORE = 1.5;

const words = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}' ]+/gu, " ")
    .split(/\s+/)
    .filter(Boolean);

/** The line's three-word phrases. */
function phrases(line: string): Set<string> {
  const w = words(line);
  const out = new Set<string>();
  for (let i = 0; i + 3 <= w.length; i++) out.add(w.slice(i, i + 3).join(" "));
  return out;
}

export class UnknownSinging {
  private lines: { text: string; at: number }[] = [];

  /** A finished line heard during worship, and whether it matched a song. */
  hear(text: string, matched: boolean, now: number) {
    if (matched) {
      this.lines = [];
      return;
    }
    if (!text.trim()) return;
    this.lines = [...this.lines.filter((l) => now - l.at < UNKNOWN_WINDOW_MS), { text: text.trim(), at: now }];
  }

  /** Whether it sounds like singing of a song nobody has added. */
  likely(now: number): boolean {
    const recent = this.lines.filter((l) => now - l.at < UNKNOWN_WINDOW_MS);
    if (recent.length < UNKNOWN_LINES) return false;
    const seen = new Map<string, number>();
    for (const l of recent) for (const p of phrases(l.text)) seen.set(p, (seen.get(p) ?? 0) + 1);
    let repeated = 0;
    for (const n of seen.values()) if (n >= 2 && ++repeated >= UNKNOWN_REPEATS) return true;
    return false;
  }

  /** The words heard, each sentence once, in the order first sung: a start for the song's lyrics. */
  draft(): string {
    const out: string[] = [];
    const have = new Set<string>();
    for (const l of this.lines) {
      for (const part of l.text.split(/(?<=[.!?])\s+/)) {
        const key = words(part).join(" ");
        if (key.split(" ").length < 2 || have.has(key)) continue;
        have.add(key);
        out.push(part.trim());
      }
    }
    return out.join("\n");
  }

  reset() {
    this.lines = [];
  }
}
