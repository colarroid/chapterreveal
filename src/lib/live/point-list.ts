import type { Slide } from "@/lib/scripture/bible";

// Sermon points in the scripture console: every one so far as one slide
// (Show all), and the label for one added by hand.

/** What these need of a point on the console's list. */
export interface ListedPoint {
  label: string;
  title: string;
  /** Named in one breath ("Points 1–3"): each one's label and words. */
  points?: { label: string; title: string }[];
  /** The verse up when it was heard. */
  scripture?: string;
}

/** Every point so far as one slide: a list, each with the verse it came with. */
export const allPointsSlide = (list: ListedPoint[]): Slide => {
  const items = list.flatMap((p) => (p.points?.length ? p.points.map((x) => ({ label: x.label, text: x.title, ...(p.scripture && { scripture: p.scripture }) })) : [{ label: p.label, text: p.title, ...(p.scripture && { scripture: p.scripture }) }]));
  const series = [...new Set(items.map((x) => x.label.replace(/\s*\d+\s*$/, "").trim().toLowerCase()))];
  const heading = series.length === 1 && series[0] && series[0] !== "point" ? `${series[0][0].toUpperCase()}${series[0].slice(1)}s` : "Sermon points";
  return { kind: "text", point: true, list: true, label: heading, heading, points: items, lines: items.map((x) => ({ verse: 0, text: x.text })), translation: "" };
};

/** The label after the last point's ("Point 3" → "Point 4"), for a point added by hand. */
export const nextLabel = (list: ListedPoint[]): string => {
  const last = [...list].reverse().find((p) => /\d+\s*$/.test(p.points?.at(-1)?.label ?? p.label));
  const label = last ? (last.points?.at(-1)?.label ?? last.label) : "Point 0";
  const m = label.match(/^(.*?)(\d+)\s*$/)!;
  const word = m[1].trim() || "Point";
  const taken = new Set(list.map((p) => p.label.toLowerCase()));
  let n = Number(m[2]) + 1;
  while (taken.has(`${word} ${n}`.toLowerCase())) n++;
  return `${word} ${n}`;
};
