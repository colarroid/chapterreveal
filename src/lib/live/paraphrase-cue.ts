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

/** Words after the cue: too few, and the verse itself is in the next line. */
export function wordsAfterCue(text: string): number {
  const t = text.toLowerCase().replace(/[’]/g, "'");
  let end = -1;
  for (const re of CUES) {
    const m = re.exec(t);
    if (m) end = Math.max(end, m.index + m[0].length);
  }
  return end < 0 ? 0 : t.slice(end).split(/\s+/).filter((w) => /[a-z0-9]/.test(w)).length;
}
