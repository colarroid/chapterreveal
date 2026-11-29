"use client";

// A chapter named with no verse, and then the verse described in the
// preacher's own words: the verse found in that chapter by meaning. At The
// Hope Nation Church (2026-11-29) the pastor said "Philippians two… Paul was
// saying that I desire that you have compassion even more for people than you
// have for yourself… people should treat others first. If you can get there.",
// and nothing came up for 40 seconds. Each line he said, compared with every
// verse of Philippians 2 by the open model the console already has
// (lib/scripture/verse-match.ts: on this computer, no cost), and each verse
// scored by its closest line: 2:5 ("Let this mind be in you", his theme) and
// 2:3 ("esteem other better than themselves", the verse he described) came
// out on top. Lines one by one, not all together: "if you can get there" and
// "further down in that same Philippians two" drowned the meaning otherwise.
//
// What's found is offered as cards for the operator, never put up by itself:
// within one chapter the nearest verse is often only a little ahead of the
// next (0.740 against 0.710 there).

import { embedTexts } from "@/lib/scripture/verse-match";

/** After a chapter is named on its own, the words said for this long are matched against it. */
export const CHAPTER_FIND_MS = 60_000;
/** Words enough to say what the verse is about, before looking. */
export const CHAPTER_FIND_WORDS = 8;
/** A verse this close or closer is offered. */
export const CHAPTER_FIND_SCORE = 0.6;
/** Other verses are offered too when this close to the nearest (up to CHAPTER_FIND_MOST). */
export const CHAPTER_FIND_NEAR = 0.04;
export const CHAPTER_FIND_MOST = 3;
/** The lines said since the chapter was named that are compared: the latest this many. */
export const CHAPTER_FIND_LINES = 10;

export interface ChapterHit {
  verse: number;
  score: number;
}

/** The verses to offer from each verse's score (verse numbers from 1): the nearest, and any as near. */
export function bestInChapter(scores: number[]): ChapterHit[] {
  const ranked = scores.map((score, i) => ({ verse: i + 1, score })).sort((a, b) => b.score - a.score);
  const first = ranked[0];
  if (!first || first.score < CHAPTER_FIND_SCORE) return [];
  return ranked.filter((h) => h.score >= CHAPTER_FIND_SCORE && first.score - h.score <= CHAPTER_FIND_NEAR).slice(0, CHAPTER_FIND_MOST);
}

const dot = (a: Float32Array, b: Float32Array) => {
  let d = 0;
  for (let i = 0; i < a.length; i++) d += a[i] * b[i];
  return d;
};

/** Each chapter's verses as numbers, worked out once (a chapter is said about again and again). */
const chapters = new Map<string, Promise<Float32Array[] | null>>();

/**
 * The verse(s) of a chapter that the lines `said` describe, from `verses`
 * (the chapter's text in the Bible on screen): each verse scored by its
 * closest line. Null while the model is loading.
 */
export async function findInChapter(key: string, verses: string[], said: string[]): Promise<ChapterHit[] | null> {
  let vs = chapters.get(key);
  if (!vs) {
    vs = embedTexts(verses.map((v) => v || " "));
    chapters.set(key, vs);
    vs.then((r) => r ?? chapters.delete(key));
  }
  const lines = said.slice(-CHAPTER_FIND_LINES).filter((l) => l.trim());
  const [vectors, heard] = await Promise.all([vs, embedTexts(lines)]);
  if (!vectors || !heard?.length) return null;
  return bestInChapter(vectors.map((v) => Math.max(...heard.map((h) => dot(h, v)))));
}
