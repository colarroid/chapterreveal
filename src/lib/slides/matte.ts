// The see-through picture of some words, from the same words drawn on black
// and on white (lib/slides/pptx-editable.ts: an imported slide's words
// pages). Where the two pictures agree, the words are solid; where they
// differ, the background shows through, by as much as they differ: on white
// a pixel is (its colour × how solid it is) plus white × the rest, on black
// just the first part. So the edges of the letters keep their softness.

/** RGBA pixels (as a canvas gives them) of the words on black and on white, into the words alone. */
export function seeThroughPixels(onBlack: Uint8ClampedArray, onWhite: Uint8ClampedArray): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(new ArrayBuffer(onBlack.length));
  for (let i = 0; i < onBlack.length; i += 4) {
    // How much of the white shows through, from the brightest channel's difference (the steadiest).
    const diff = Math.max(onWhite[i] - onBlack[i], onWhite[i + 1] - onBlack[i + 1], onWhite[i + 2] - onBlack[i + 2]);
    const alpha = Math.min(255, Math.max(0, 255 - diff));
    out[i + 3] = alpha;
    if (alpha === 0) continue;
    // The colour itself: what's on black, undone of being mixed with it.
    for (let c = 0; c < 3; c++) out[i + c] = Math.min(255, Math.round((onBlack[i + c] * 255) / alpha));
  }
  return out;
}
