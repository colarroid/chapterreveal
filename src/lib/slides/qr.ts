import { create } from "qrcode";

// A QR code on a slide: the link it opens, and its drawing (one SVG path, so
// it's sharp at any size), in one of three styles.

export const QR_STYLES = ["rounded", "dots", "square"] as const;
export type QrStyle = (typeof QR_STYLES)[number];

/** Longer, the squares get too small to scan from a seat. */
export const MAX_QR_URL = 500;
/** Longer than this (most Google Forms links), a code needs to be big, or its link shortened. */
export const LONG_QR_URL = 80;

/** The quiet edge a scanner needs round the code, in squares. */
const MARGIN = 3;
/** The logo's share of the code's width: about 6% of the code, where the error correction used with one (Q) makes up for 25%. (H, more still, makes the squares smaller, and long links stopped scanning.) */
const LOGO_SHARE = 0.24;
/** The three corner marks are this many squares wide. */
const EYE = 7;

/**
 * A web address as typed or pasted ("mychurch.com/give"), ready for a code:
 * with https:// put on when it's left out. Null when it isn't one.
 */
export function qrUrl(typed: unknown): string | null {
  if (typeof typed !== "string") return null;
  const t = typed.trim();
  if (!t || /\s/.test(t)) return null;
  const url = /^https?:\/\//i.test(t) ? t : `https://${t}`;
  if (url.length > MAX_QR_URL) return null;
  try {
    const { protocol, hostname } = new URL(url);
    return /^https?:$/.test(protocol) && /^(?:[^.]+\.)+[^.\d]{2,}$/.test(hostname) ? url : null;
  } catch {
    return null;
  }
}

/** A box with its corners rounded by `r` (one for all, or each from the top left, clockwise). */
function box(x: number, y: number, s: number, r: number | [number, number, number, number]): string {
  const [a, b, c, d] = typeof r === "number" ? [r, r, r, r] : r;
  const arc = (k: number, dx: number, dy: number) => (k ? `a${k} ${k} 0 0 1 ${dx * k} ${dy * k}` : "");
  return `M${x + a} ${y}H${x + s - b}${arc(b, 1, 1)}V${y + s - c}${arc(c, -1, 1)}H${x + d}${arc(d, -1, -1)}V${y + a}${arc(a, 1, -1)}z`;
}

/** The centres of a code's small marks (5 squares wide), which scanners line it up by: none in the smallest. */
function marks(version: number): [number, number][] {
  if (version < 2) return [];
  const n = version * 4 + 17;
  const count = Math.floor(version / 7) + 2;
  const step = version === 32 ? 26 : Math.ceil((n - 13) / (2 * count - 2)) * 2;
  const at = [6, ...Array.from({ length: count - 1 }, (_, i) => n - 7 - (count - 2 - i) * step)];
  // Not where the corner marks are.
  const last = at.length - 1;
  return at.flatMap((x, i) => at.flatMap((y, j): [number, number][] => ((i === 0 && (j === 0 || j === last)) || (i === last && j === 0) ? [] : [[x, y]])));
}

export interface QrDrawing {
  /** Its width and height in squares, edge included. */
  size: number;
  /** Everything dark, filled "evenodd" (the corner marks have a gap in them). */
  path: string;
  /** Where the logo goes, when there's one. */
  logo: { at: number; size: number } | null;
}

export function qrDrawing(url: string, style: QrStyle, logo: boolean): QrDrawing {
  const { modules, version } = create(url, { errorCorrectionLevel: logo ? "Q" : "M" });
  const n = modules.size;
  // The squares left out for the logo: a whole number, centred.
  let gap = logo ? Math.round(n * LOGO_SHARE) : 0;
  if (gap && (n - gap) % 2) gap++;
  const from = (n - gap) / 2;
  const inLogo = (x: number, y: number) => gap > 0 && x >= from && x < from + gap && y >= from && y < from + gap;
  const inEye = (x: number, y: number) => (y < EYE && (x < EYE || x >= n - EYE)) || (y >= n - EYE && x < EYE);
  // Whole, not in dots: broken up, a scanner can't find them. (Not the ones a logo covers.)
  const small = style === "square" ? [] : marks(version).filter(([x, y]) => ![-2, 2].some((dx) => [-2, 2].some((dy) => inLogo(x + dx, y + dy))));
  const inSmall = (x: number, y: number) => small.some(([a, b]) => Math.abs(x - a) <= 2 && Math.abs(y - b) <= 2);
  const dark = (x: number, y: number) => x >= 0 && y >= 0 && x < n && y < n && !inEye(x, y) && !inSmall(x, y) && !inLogo(x, y) && !!modules.get(y, x);
  const round = style === "square" ? 0 : 1;
  let path = "";
  for (const [x, y] of [
    [0, 0],
    [n - EYE, 0],
    [0, n - EYE],
  ]) {
    const [X, Y] = [x + MARGIN, y + MARGIN];
    path += box(X, Y, EYE, 2 * round) + box(X + 1, Y + 1, EYE - 2, 1.2 * round) + box(X + 2, Y + 2, EYE - 4, 0.8 * round);
  }
  for (const [x, y] of small) {
    const [X, Y] = [x + MARGIN - 2, y + MARGIN - 2];
    path += box(X, Y, 5, 1.2) + box(X + 1, Y + 1, 3, 0.6) + box(X + 2, Y + 2, 1, 0.3);
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!dark(x, y)) continue;
      const [X, Y] = [x + MARGIN, y + MARGIN];
      if (style === "square") path += box(X, Y, 1, 0);
      else if (style === "dots") path += box(X, Y, 1, 0.5);
      else {
        // Joined to its neighbours, rounded where it has none.
        const [up, right, down, left] = [dark(x, y - 1), dark(x + 1, y), dark(x, y + 1), dark(x - 1, y)];
        const r = (p: boolean, q: boolean) => (p || q ? 0 : 0.5);
        path += box(X, Y, 1, [r(up, left), r(up, right), r(down, right), r(down, left)]);
      }
    }
  }
  return { size: n + MARGIN * 2, path, logo: gap ? { at: from + MARGIN + 0.5, size: gap - 1 } : null };
}

/** How light a colour looks (WCAG), 0 black to 1 white. */
function light(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Whether phones can read the code in these colours: dark on light, and well apart (many can't read it the other way round). */
export function qrScans(code: string, background: string): boolean {
  return (light(background) + 0.05) / (light(code) + 0.05) >= 3;
}
