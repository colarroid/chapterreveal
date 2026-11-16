// Translation names as preachers say them: "in the KJV", "King James",
// "New King James Version", "let's read it in the Amplified". The last one
// mentioned wins, so "in NKJV... sorry, in KJV" lands on KJV.
//
// Some names are ordinary words ("the message", "good news", "living"), so
// those only count with a word that marks them as a Bible: "version",
// "translation", "Bible", or "in the …" / "from the …" before them.

export interface SpokenTranslation {
  /** The short name, as on screen: "KJV". */
  short: string;
  /** Where in the text it was said, for "the last one wins". */
  at: number;
}

interface Pattern {
  short: string;
  /** Matched anywhere: abbreviations and names nobody says by accident. */
  plain: RegExp[];
  /** Only matched as "in the X" / "X version" / "X translation" / "X Bible". */
  marked?: RegExp[];
}

// Abbreviations as transcribed: "KJV", "K J V", "k.j.v".
const abbr = (letters: string) => new RegExp(`\\b${letters.split("").join("[\\s.]?")}\\b\\.?`, "gi");
const MARK_BEFORE = String.raw`(?:\b(?:in|from|using|read(?:ing)?(?: it)? (?:in|from))\s+(?:the\s+)?)`;
const MARK_AFTER = String.raw`(?:\s+(?:version|translation|bible)\b)`;
const marked = (name: string) => new RegExp(`(?:${MARK_BEFORE}${name}\\b|\\b${name}${MARK_AFTER})`, "gi");

const PATTERNS: Pattern[] = [
  // Longer names first where one contains another ("New King James" before "King James").
  { short: "NKJV", plain: [abbr("nkjv"), /\bnew king james(?: version)?\b/gi] },
  { short: "AKJV", plain: [abbr("akjv"), /\bamerican king james(?: version| bible)?\b/gi] },
  { short: "UKJV", plain: [abbr("ukjv"), /\bupdated king james(?: version| bible)?\b/gi] },
  { short: "KJV", plain: [abbr("kjv"), /\bking james(?: version| bible)?\b/gi, /\bauthori[sz]ed version\b/gi] },
  { short: "NIV", plain: [abbr("niv"), /\bnew international version\b/gi] },
  { short: "NLT", plain: [abbr("nlt"), /\bnew living translation\b/gi], marked: ["new living"].map(marked) },
  { short: "ESV", plain: [abbr("esv"), /\benglish standard version\b/gi] },
  { short: "NASB", plain: [abbr("nasb"), /\bnew american standard(?: bible| version)?\b/gi] },
  { short: "ASV", plain: [abbr("asv"), /\b(?<!new )american standard version\b/gi] },
  // The Classic edition before plain Amplified, which its name contains.
  { short: "AMPC", plain: [abbr("ampc"), /\bamplified classic(?: edition| version| bible)?\b/gi, /\bclassic amplified(?: version| bible)?\b/gi] },
  // "Romans twelve verse two, AMP says" (Hope Nation, 2026-11-15).
  { short: "AMP", plain: [/\bamp\b(?=[,.]?\s+(?:says|reads|puts it|renders it)\b)/gi, /\bamplified (?:version|bible|translation)\b/gi], marked: ["amplified", "amp"].map(marked) },
  { short: "MSG", plain: [], marked: ["the message", "message"].map(marked) },
  // The Good News Translation is also published as the Good News Bible (GNB):
  // one translation, either name (FAMILY links the two short names). Never
  // "in the good news" alone: sermons say that all the time.
  { short: "GNT", plain: [abbr("gnt"), abbr("gnb"), /\bgood news (?:translation|bible|version)\b/gi] },
  { short: "CSB", plain: [abbr("csb"), /\bchristian standard bible\b/gi] },
  // The Updated Edition before plain NRSV, which its name contains.
  {
    short: "NRSVUE",
    plain: [abbr("nrsvue"), /\bn[\s.]?r[\s.]?s[\s.]?v,?\s+updated(?: edition)?\b/gi, /\bnew revised standard version,?\s+updated(?: edition)?\b/gi],
  },
  { short: "NRSV", plain: [abbr("nrsv"), /\bnew revised standard version\b/gi] },
  { short: "RSV", plain: [/\b(?<!n)r[\s.]?s[\s.]?v\b/gi, /\b(?<!new )revised standard version\b/gi] },
  { short: "TPT", plain: [abbr("tpt"), /\bpassion translation\b/gi] },
  { short: "BSB", plain: [abbr("bsb"), /\bberean(?: standard)?(?: bible)?\b/gi] },
  { short: "NHEB", plain: [abbr("nheb"), /\bnew heart english bible\b/gi] },
  { short: "BBE", plain: [abbr("bbe"), /\bbible in basic english\b/gi, /\bbasic english\b/gi] },
  { short: "WEB", plain: [/\bworld english bible\b/gi] },
  { short: "YLT", plain: [abbr("ylt"), /\byoung'?s literal(?: translation)?\b/gi] },
  // "Webster" alone is also a dictionary: only with "bible" or a reading cue.
  { short: "WBT", plain: [/\bwebster'?s? bible\b/gi], marked: ["webster"].map(marked) },
  { short: "ACV", plain: [abbr("acv"), /\ba conservative version\b/gi] },
  // "Darby" alone is how the transcriber often writes "Daddy" ("Darby said,
  // okay"): only with "Bible"/"translation"/"version" or a reading cue.
  { short: "DBY", plain: [/\bdarby (?:bible|translation|version)\b/gi], marked: ["darby(?![’']s)"].map(marked) },
];

/**
 * Every translation named in the text, in the order said. "New King James"
 * isn't also counted as "King James": a shorter name inside a longer one
 * already matched is skipped.
 */
export function spokenTranslations(text: string): SpokenTranslation[] {
  const found: { short: string; start: number; end: number }[] = [];
  for (const p of PATTERNS) {
    for (const re of [...p.plain, ...(p.marked ?? [])]) {
      re.lastIndex = 0;
      for (const m of text.matchAll(re)) {
        const start = m.index ?? 0;
        const end = start + m[0].length;
        if (found.some((f) => start < f.end && end > f.start)) continue;
        found.push({ short: p.short, start, end });
      }
    }
  }
  return found.sort((a, b) => a.start - b.start).map((f) => ({ short: f.short, at: f.start }));
}

/** The translation asked for last in the text, if any; one said "first" ("the NLT first, then the NKJV") wins. */
export function lastSpokenTranslation(text: string): SpokenTranslation | null {
  const all = spokenTranslations(text);
  if (!all.length) return null;
  // "Give it to me in the NLT first, then … the NKJV" (Hope Nation, 2026-11-08):
  // the one said "first" goes up now; the other is asked for again later.
  const first = all.find((t, i) => i < all.length - 1 && /\bfirst\b/i.test(text.slice(t.at, all[i + 1].at).slice(0, 20)));
  return first ?? all[all.length - 1];
}

// When the church doesn't have the exact one asked for, the nearest edition
// it does have: "Amplified" with only the Classic edition, and so on.
const FAMILY: Record<string, string[]> = {
  AMP: ["AMPC"],
  AMPC: ["AMP"],
  // The NRSV and its Updated Edition: either asked for, whichever the church has.
  // (The older RSV is a different translation and stays apart.)
  NRSV: ["NRSVUE"],
  NRSVUE: ["NRSV"],
  GNT: ["GNB"],
  GNB: ["GNT"],
  NASB: ["NASB20", "NASB2020", "NASB95", "NASB1995"],
  NIV: ["NIV2011", "NIVUK"],
  NLT: ["NLTCE"],
};

const key = (short: string) => short.toUpperCase().replace(/[^A-Z0-9]/g, "");

/**
 * The church's translation for a name the preacher said: the same short
 * name ("NKJV", however it was typed when uploaded), else a close edition.
 */
export function matchSpokenTranslation<T extends { short: string }>(list: T[], said: string): T | undefined {
  const want = key(said);
  return list.find((t) => key(t.short) === want) ?? (FAMILY[want] ?? []).map((k) => list.find((t) => key(t.short) === k)).find(Boolean);
}
