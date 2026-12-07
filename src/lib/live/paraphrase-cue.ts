// Whether a line of the sermon sounds like the preacher bringing in
// scripture without naming it: "the Bible says…", "Jesus said…", "it is
// written…". Only those lines are sent to the AI to find a verse put in the
// preacher's own words (api/sermons/paraphrase); a sermon talks about God all
// the time, and most of it isn't a verse.

const CUES = [
  // The Bible, scripture, God's word says / tells us / reminds us.
  /\b(?:the\s+)?(?:bible|scriptures?|word\s+of\s+god|god'?s\s+word|word)\s+(?:says|said|tells|told|teaches|declares|reminds|promises|records|puts\s+it|(?:was|is)\s+saying)\b/,
  /\b(?:it\s+is|it'?s)\s+written\b/,
  /\bas\s+it\s+is\s+written\b/,
  /\bthe\s+bible\s+(?:is\s+clear|makes\s+it\s+clear)\b/,
  // Someone in the Bible said or wrote it.
  // Not "the man of God said" (the pastor) or "a woman of God". "Paul was
  // saying that…" too (The Hope Nation Church, 2026-11-29, describing
  // Philippians 2:3-4 and asking the desk to find it).
  /\b(?<!\bof\s)(?:jesus|the\s+lord|god|paul|peter|john|james|david|solomon|moses|isaiah|jeremiah|the\s+psalmist|the\s+apostle(?:\s+\w+)?|the\s+prophet(?:\s+\w+)?|the\s+writer\s+of\s+hebrews|the\s+preacher)\s+(?:said|says|wrote|writes|declared|declares|told|tells|promised|reminds|(?:was|is)\s+(?:saying|telling\s+us|talking\s+about))\b/,
  /\bin\s+the\s+words\s+of\s+(?:jesus|paul|the\s+psalmist|scripture)\b/,
  /\bremember\s+what\s+(?:jesus|paul|the\s+bible|scripture|god)\s+said\b/,
];

/** Whether `text` brings in scripture without a reference (one has been checked for already). */
export function soundsLikeScripture(text: string): boolean {
  const t = text.toLowerCase().replace(/[’]/g, "'");
  return CUES.some((re) => re.test(t));
}

// A word to the media desk in the middle of it ("The Bible says, and media
// give it to me": The Hope Nation Church, 2026-12-06, before "He says, I am
// close. To the brokenhearted."): not the verse's words.
const DESK = String.raw`(?:media(?:\s+team)?|projection(?:ist)?|tech(?:nical)?(?:\s+team)?|screen|operator)`;
const DESK_ASK = new RegExp(
  String.raw`[,;]?\s*(?:and\s+)?(?:${DESK}\s*,?\s*(?:please\s*,?\s*)?(?:give|put|bring|show|display|throw|project)\b(?:\s+(?:it|that|this|them|up|on|to|for|me|us|the|screen|please))*|(?:give|put|bring|show|throw)\s+(?:it|that|this)\s+(?:up\s+)?(?:to|for|on)\s+(?:me|us|the\s+screen)\s*,?\s*${DESK}|${DESK}\s*,?\s*(?:can|could|may)\s+(?:i|we)\s+(?:have|get|see)\s+(?:it|that|this))`,
  "gi",
);

/** The line without a word to the media desk in it ("and media give it to me"). */
export function withoutDeskAsk(text: string): string {
  return text.replace(DESK_ASK, "").replace(/\s+([.,!?])/g, "$1").replace(/\s{2,}/g, " ").replace(/^[\s.,;!?]+/, "").trim();
}

/** Words after the cue: too few, and the verse itself is in the next line. A word to the media desk doesn't count. */
export function wordsAfterCue(text: string): number {
  const t = withoutDeskAsk(text).toLowerCase().replace(/[’]/g, "'");
  let end = -1;
  for (const re of CUES) {
    const m = re.exec(t);
    if (m) end = Math.max(end, m.index + m[0].length);
  }
  return end < 0 ? 0 : t.slice(end).split(/\s+/).filter((w) => /[a-z0-9]/.test(w)).length;
}
