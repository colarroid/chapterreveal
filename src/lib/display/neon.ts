// The Neon lyrics style's lines (components/slide-view.tsx): what goes large,
// and what's a translation. Words in ( ) or [ ] are usually a translation of
// the line ("Oluwa o (Oh Lord)"): they come out of the line and go on a small
// line of their own underneath, brackets and all. A bracket left open at the
// end of a line carries on into the next ("(Oh my God, you are" | "so
// good)").

export interface NeonLine {
  /** The line's words, outside the brackets: the last goes large. Empty for a line that's only a translation. */
  words: string[];
  /** What was in brackets on this line, brackets included, each a small line under it. */
  notes: string[];
}

const OPEN = new Set(["(", "["]);
const CLOSE = new Set([")", "]"]);
const clean = (s: string) => s.replace(/\s+/g, " ").trim();

export function neonLines(lines: string[]): NeonLine[] {
  let open = false;
  return lines.map((text) => {
    let main = "";
    let note = "";
    const notes: string[] = [];
    for (const ch of text) {
      if (!open && OPEN.has(ch)) {
        open = true;
        main += " ";
        note = ch;
      } else if (open && CLOSE.has(ch)) {
        open = false;
        // Nothing between the brackets: nothing to show.
        if (clean(note.slice(1))) notes.push(clean(note + ch));
        note = "";
      } else if (open) note += ch;
      else main += ch;
    }
    // Still open at the end of the line: what's been said of it so far, and the rest follows.
    if (open && clean(note.replace(/^[([]/, ""))) notes.push(clean(note));
    return { words: clean(main).split(" ").filter(Boolean), notes };
  });
}

/**
 * A line's small lead-in and its large ending. A last word under three
 * letters ("o", "e", "oh": Yoruba lines often end so) takes the word before
 * it along, so the large part says something: "Oluwa o se o" is "Oluwa o"
 * over "SE O".
 */
export function leadAndBig(words: string[]): { lead: string; big: string } {
  if (!words.length) return { lead: "", big: "" };
  let from = words.length - 1;
  if (words[from].replace(/[^\p{L}\p{N}]/gu, "").length < 3 && from > 0) from -= 1;
  return { lead: words.slice(0, from).join(" "), big: words.slice(from).join(" ") };
}
