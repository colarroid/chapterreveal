import type { CSSProperties } from "react";
import type { Slide } from "@/lib/scripture/bible";
import type { LowerThird } from "@/lib/display/theme";

// Sermon points and the sermon's title as a subtitle: the points link's lower
// third and scripture's, for every church, as the homepage shows it
// (landing/live-screens.tsx). The label small in the notes' yellow, the words
// large and white under it, both from the same left edge. The church's own
// place, side, width, height, size, shadow and band still hold; its capitals
// don't: the words stay as the preacher said them.

/** The notes look's yellow. No green in it to speak of: it stays when the livestream's green is keyed out. */
const YELLOW = "#f5b80b";
/** The words' size, in hundredths of the screen's width: larger only for a church whose Size setting is over 100%. */
const SIZE = 3.6;
/** The label beside the words' size. */
const LABEL = 0.53;
const LABEL_LINE = 1.2;
const LABEL_GAP = 0.3;
const LINE = 1.15;
/** About how wide a letter is, beside the words' size. */
const LETTER = 0.54;
const MOST_ROWS = 4;

/** Words in at most `rows` lines, as even as they go. */
export function evenRows(text: string, rows: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const wrap = (most: number) => {
    const out: string[] = [];
    for (const w of words) {
      const last = out.at(-1);
      if (last !== undefined && last.length + 1 + w.length <= most) out[out.length - 1] = `${last} ${w}`;
      else out.push(w);
    }
    return out;
  };
  for (let most = Math.ceil(text.length / rows); most < text.length; most++) {
    const got = wrap(most);
    if (got.length <= rows) return got;
  }
  return words.length ? [words.join(" ")] : [];
}

/**
 * The point's words in the number of lines that lets them be largest in the
 * room there is: `width` and `height` of the text box and the `size` they'd
 * be at most, all in the same unit. The fewest lines when it's all the same.
 */
export function pointRows(text: string, width: number, height: number, size: number): string[] {
  let best = evenRows(text, 1);
  let largest = 0;
  for (let n = 1; n <= MOST_ROWS; n++) {
    const rows = evenRows(text, n);
    const longest = Math.max(1, ...rows.map((r) => r.length));
    const fits = Math.min(size, width / (longest * LETTER), height / (LABEL * (LABEL_LINE + LABEL_GAP) + rows.length * LINE));
    if (fits > largest * 1.02) {
      largest = fits;
      best = rows;
    }
  }
  return best;
}

/** The small line over the words: "Point 1", or "Sermon title · Romans 8:28". */
export const lowerLabel = (slide: Slide) =>
  slide.sermonTitle ? [slide.label, ...(slide.sermonTitle.passages ?? (slide.sermonTitle.passage ? [slide.sermonTitle.passage] : []))].join(" · ") : (slide.heading ?? slide.label);

export function PointLower({ slide, look, textShadow }: { slide: Slide; look: LowerThird; textShadow: CSSProperties["textShadow"] }) {
  const size = SIZE * Math.max(1, look.scale);
  const style: CSSProperties = {
    fontFamily: "var(--font-inter-face), system-ui, sans-serif",
    fontWeight: 800,
    letterSpacing: "-0.02em",
    lineHeight: LINE,
    color: "#ffffff",
    // --fit: the largest that fits the box, measured by the slide (slide-view.tsx).
    fontSize: `calc(${size.toFixed(3)}cqw * var(--fit, 1))`,
    textShadow,
  };
  const side = look.align === "center" ? "mx-auto" : look.align === "right" ? "ml-auto" : "";

  if (slide.points?.length && !slide.sermonTitle)
    // Points as a list (Show all, or named together): each number in yellow and its words, in
    // two columns once there are four or more, read down the first and then the second.
    return (
      <div className={`${side} w-fit max-w-full text-left`} style={{ ...style, ...(slide.points.length >= 4 && { columnCount: 2, columnGap: "1.6em" }) }}>
        {slide.points.map((p, i) => (
          // A point that wraps carries on under its words, not under its number.
          <div key={i} className="grid break-inside-avoid grid-cols-[auto_1fr] gap-x-[0.35em] pb-[0.15em]">
            <span className="tabular-nums" style={{ color: YELLOW }}>{`${p.label.match(/(\d+)\s*$/)?.[1] ?? i + 1}.`}</span>
            <span>{p.text}</span>
          </div>
        ))}
      </div>
    );

  // The text box: its width is of the space between the margins (6 each side), its height of the screen's (16:9).
  const rows = pointRows(slide.lines[0]?.text ?? "", (look.width / 100) * 88, (look.height / 100) * 56.25, size);
  return (
    <div className={`${side} w-max text-left`} style={style}>
      <p style={{ color: YELLOW, fontSize: `${LABEL}em`, fontWeight: 700, letterSpacing: 0, lineHeight: LABEL_LINE, marginBottom: `${LABEL_GAP}em` }}>{lowerLabel(slide)}</p>
      <p>
        {rows.map((r, i) => (
          <span key={i} className="block whitespace-nowrap">
            {r}
          </span>
        ))}
      </p>
    </div>
  );
}
