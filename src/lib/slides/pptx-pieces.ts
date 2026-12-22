// A slide's XML in pieces, each a slide of its own with some of the shapes, so
// a slide of hundreds is read and drawn a few at a time and the console can
// answer in between. The Hope Nation Church's deck has 420 shapes a slide,
// half a megabyte: in one go each froze a church laptop for half a second
// (measured 2026-12-22).

const PIECE_CHARS = 40_000;
const TAG = /<(\/?)([\w:.-]+)(?:"[^"]*"|'[^']*'|[^>"'])*?(\/?)>/g;

/** The slide in pieces, its shapes in order; the whole of it alone when it's small, or isn't plain enough to cut. */
export function slidePieces(xml: string, size = PIECE_CHARS): string[] {
  if (xml.length <= size * 1.5 || /<!--|<!\[CDATA\[/.test(xml)) return [xml];
  const open = xml.indexOf("<p:spTree>");
  const close = xml.lastIndexOf("</p:spTree>");
  if (open === -1 || close === -1) return [xml];
  const from = open + "<p:spTree>".length;
  let depth = 0;
  let start = from;
  let name = "";
  /** Where the shapes begin: after the tree's own two parts. */
  let first = from;
  const ends: number[] = [];
  TAG.lastIndex = from;
  for (let m = TAG.exec(xml); m && m.index < close; m = TAG.exec(xml)) {
    if (depth === 0) {
      if (m[1]) return [xml];
      start = m.index;
      name = m[2];
    }
    if (m[1]) depth--;
    else if (!m[3]) depth++;
    if (depth === 0) {
      const end = TAG.lastIndex;
      if (name === "p:nvGrpSpPr" || name === "p:grpSpPr") {
        if (ends.length) return [xml];
        first = end;
      } else if (start >= first) ends.push(end);
    }
  }
  if (depth !== 0 || ends.length < 2) return [xml];
  const head = xml.slice(0, first);
  const foot = xml.slice(close);
  const pieces: string[] = [];
  let at = first;
  ends.forEach((end, i) => {
    if (end - at >= size || i === ends.length - 1) {
      pieces.push(head + xml.slice(at, end) + foot);
      at = end;
    }
  });
  return pieces;
}
