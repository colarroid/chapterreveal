import { seeThroughPixels } from "./matte";

// Each text box's words as designed, from an imported slide's words-only
// pages (lib/slides/pptx-editable.ts): the words on black, on white, and
// each box's words in its own flat colour (WORD_COLOURS).
//
//   - Black and white give every pixel's colour and how see-through it is
//     (lib/slides/matte.ts), soft letter edges and shadows included.
//   - The colours say which box each pixel is (whatever the shape of its
//     frame: words often run outside it). What has no colour of its own (a
//     shadow, a glow, an outline beside the letters) goes with the nearest
//     box's words.
//   - Each box's picture is just the area its words cover, with only its
//     own pixels: a neighbour's words never come along.

export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export interface WordPicture {
  key: number;
  /** Where it is on the page, in pixels. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Its RGBA pixels, w × h. */
  data: Uint8ClampedArray<ArrayBuffer>;
}

/** Below this, a pixel is clear. */
const CLEAR = 8;
/** How far (pixels) a shadow or glow can be from its words and still go with them. */
const REACH = 24;

const rgb = (hex: string) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Whose each pixel is, from its colour on the words-by-box page: a key, or -1 (no one's). */
export function owners(byBox: Pixels, colours: string[], keys: number[]): Int16Array {
  const out = new Int16Array(byBox.width * byBox.height).fill(-1);
  // Each colour as its direction away from white (a soft edge is the same colour, partly white).
  const dirs = keys.map((k) => {
    const [r, g, b] = rgb(colours[k]).map((c) => 255 - c);
    const n = Math.hypot(r, g, b) || 1;
    return [r / n, g / n, b / n];
  });
  const d = byBox.data;
  for (let p = 0, i = 0; i < d.length; p++, i += 4) {
    const r = 255 - d[i];
    const g = 255 - d[i + 1];
    const b = 255 - d[i + 2];
    const n = Math.hypot(r, g, b);
    if (n < 24) continue;
    let best = -1;
    let score = 0.8;
    for (let k = 0; k < dirs.length; k++) {
      const s = (r * dirs[k][0] + g * dirs[k][1] + b * dirs[k][2]) / n;
      if (s > score) {
        score = s;
        best = keys[k];
      }
    }
    out[p] = best;
  }
  return out;
}

/** What's seen but no one's (a shadow, a glow) goes to the nearest owned pixel's box, within REACH. */
function spread(owner: Int16Array, alpha: (p: number) => number, width: number) {
  const dist = new Uint8Array(owner.length);
  const queue = new Int32Array(owner.length);
  let head = 0;
  let tail = 0;
  for (let p = 0; p < owner.length; p++) if (owner[p] >= 0) queue[tail++] = p;
  while (head < tail) {
    const p = queue[head++];
    if (dist[p] >= REACH) continue;
    const x = p % width;
    for (const q of [p - 1, p + 1, p - width, p + width]) {
      if (q < 0 || q >= owner.length || owner[q] >= 0 || alpha(q) <= CLEAR) continue;
      if ((q === p - 1 && x === 0) || (q === p + 1 && x === width - 1)) continue;
      owner[q] = owner[p];
      dist[q] = dist[p] + 1;
      queue[tail++] = q;
    }
  }
}

/**
 * Each box's words picture, from the slide's three words pages (all the same
 * size). `clearAlready`: the page on white came back see-through (the
 * converter left the background empty), so it's the words alone as it is.
 */
export function wordPictures(onBlack: Pixels, onWhite: Pixels, byBox: Pixels, colours: string[], keys: number[], clearAlready = false): WordPicture[] {
  const { width, height } = onWhite;
  const words = clearAlready ? onWhite.data : seeThroughPixels(onBlack.data, onWhite.data);
  const owner = owners(byBox, colours, keys);
  // Only what's seen belongs to anyone.
  for (let p = 0; p < owner.length; p++) if (words[p * 4 + 3] <= CLEAR) owner[p] = -1;
  spread(owner, (p) => words[p * 4 + 3], width);
  const out: WordPicture[] = [];
  for (const key of keys) {
    let x0 = width;
    let y0 = height;
    let x1 = -1;
    let y1 = -1;
    for (let p = 0; p < owner.length; p++) {
      if (owner[p] !== key) continue;
      const x = p % width;
      const y = (p - x) / width;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    if (x1 < 0) continue;
    // A pixel's margin, for the softest edge.
    x0 = Math.max(0, x0 - 1);
    y0 = Math.max(0, y0 - 1);
    x1 = Math.min(width - 1, x1 + 1);
    y1 = Math.min(height - 1, y1 + 1);
    const w = x1 - x0 + 1;
    const h = y1 - y0 + 1;
    const data = new Uint8ClampedArray(new ArrayBuffer(w * h * 4));
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = (y0 + y) * width + x0 + x;
        if (owner[p] !== key) continue;
        const o = (y * w + x) * 4;
        data.set(words.subarray(p * 4, p * 4 + 4), o);
      }
    }
    out.push({ key, x: x0, y: y0, w, h, data });
  }
  return out;
}
