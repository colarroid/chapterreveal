// "First Corinthians nine verse twenty five… I want us to read to verse
// twenty seven": with verse 25 up, "read to verse 27" means 25 to 27, not
// verse 27 on its own (Habitat, 28 Oct: 9:27 went up alone for seven
// seconds). "Go to verse 27" still means verse 27.

import type { Detection, VerseRef } from "@/lib/scripture/parser";

/**
 * Said just before the verse: reading on to it, not jumping there. ("And we are gonna read it to verse
 * fifteen", with Amos 9:13 up: 9:15 went up alone, Hope Nation, 2026-12-31.)
 */
const READ_TO = /\b(?:read(?:ing)?\s+(?:(?:it|this|that|on|down|all|the\s+way|from\s+there|up)\s+){0,3}(?:to|till|until|through|thru)|(?:up\s+)?(?:till|until|through|thru))\s+(?:verses?\s+)?$/i;
/** A range read out loud stays short; a bigger jump is a new place. */
const MAX_SPAN = 20;

/**
 * The detection as meant: a single follow-up verse said as "read to verse N"
 * becomes the range from the verse up now (`up`) to N, in the same chapter.
 */
export function readTo(d: Detection, text: string, up: VerseRef | null): Detection {
  const n = d.ref.verseStart;
  if (d.kind !== "followup" || n === undefined || (d.ref.verseEnd ?? n) !== n || !up || up.verseStart === undefined) return d;
  if (up.book !== d.ref.book || up.chapter !== d.ref.chapter) return d;
  const from = up.verseStart;
  if (n <= from || n - from > MAX_SPAN) return d;
  // The words before the verse: "verse" itself is part of the detection.
  if (!READ_TO.test(text.slice(Math.max(0, d.start - 40), d.start))) return d;
  return { ...d, ref: { ...d.ref, verseStart: from, verseEnd: n } };
}
