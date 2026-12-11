import type { Background } from "./theme";

// Ember's colours (Design → Song Lyrics → Theme → Ember), from the church's
// background: its smoke and glow laid over any background, in that
// background's colour made vivid (a navy background, blue smoke; a dark red
// one, red). A picture or video takes blue.

export type Rgb = [number, number, number];

const BLUE: Rgb = [0.13, 0.31, 0.91];

function hex(c: string): Rgb | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(c.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** `glow`: the colour at full strength; `tint`: lighter, for the smoke itself. */
export function emberColors(bg: Background): { glow: Rgb; tint: Rgb } {
  const base = bg.type === "color" ? hex(bg.color) : bg.type === "gradient" ? hex(bg.from) : null;
  const top = base ? Math.max(...base) : 0;
  // Black, or near it, or grey: no colour to take, so blue.
  const grey = base ? top - Math.min(...base) < 0.04 : true;
  const glow: Rgb = !base || top < 0.02 || grey ? BLUE : [base[0] / top, base[1] / top, base[2] / top];
  const tint = glow.map((v) => v + (1 - v) * 0.45) as Rgb;
  return { glow, tint };
}

/** As CSS's space-separated 0–255, for rgb(var(--x) / a). */
export const cssRgb = (c: Rgb) => c.map((v) => Math.round(v * 255)).join(" ");
