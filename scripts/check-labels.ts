// The held-out sermons of the sermon dataset (built 2026-11-29 from 30 YouTube
// transcripts, kept out of this repository), replayed through the console's
// code and scored against their labels: sermon points against the hand labels,
// quotes against the verified ones. Run after a change to either, to see it
// helped and broke nothing.
//   npm run check:labels -- path/to/reedark-sermon-dataset path/to/transcripts
import fs from "node:fs";
import path from "node:path";
import { shapeOf, type Translation } from "../src/lib/scripture/bible";
import { readSermonText } from "../src/lib/scripture/sermon-text";
import { contextAfterReading, detectWithCarry, unfinishedTail, type ParseContext } from "../src/lib/scripture/parser";
import { recogniseQuote, VerseTextIndex, withLineBefore } from "../src/lib/scripture/verse-text";
import { findCue, PointTracker } from "../src/lib/live/sermon-points";

const [dataset, transcripts] = process.argv.slice(2);
if (!dataset || !transcripts) throw new Error("npm run check:labels -- <dataset folder> <transcripts folder>");
const jsonl = (f: string) => fs.readFileSync(path.join(dataset, "eval", f), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const points = jsonl("4_sermon_points.jsonl").filter((r) => r.label_source === "manual_review");
const quotesTrue = jsonl("2_direct_quotations.jsonl");
const quotesFalse = jsonl("2b_quote_false_matches.jsonl");
const files = [...new Set(points.map((r) => r.file as string))];

const load = (id: string) => ({ ...(JSON.parse(fs.readFileSync(`data/bibles/${id}.json`, "utf8")) as Translation), id });
const shape = shapeOf(load("kjv"));
const indexes: { index: VerseTextIndex; id: string }[] = [];
for (const id of ["kjv", "bsb", "asv", "nheb", "akjv", "ylt", "wbt"]) indexes.push({ index: await VerseTextIndex.build(load(id), Infinity), id });

let tp = 0, fp = 0, fn = 0, qFound = 0, qFalse = 0, qMissed = 0;
const errors: string[] = [];
for (const file of files) {
  const s = readSermonText(fs.readFileSync(path.join(transcripts, file), "utf8"));
  // Sermon points: the line each point came from (its signpost, the last before it with its number).
  const emitted: { seq: number; number: number }[] = [];
  let seqNow = 0;
  const t = new PointTracker((p) => emitted.push({ seq: seqNow, number: p.number }));
  // Quotes, as the console finds them.
  const quoted = new Set<number>();
  let ctx: ParseContext = {};
  let carry: string | null = null;
  let last = "";
  let current: { book: number; chapter: number; verse: number } | null = null;
  for (const l of s.lines) {
    seqNow = l.seq;
    t.tick(l.start_ms - 1);
    t.heard(l.text, l.start_ms);
    t.tick(l.start_ms);
    const res = detectWithCarry(l.text, shape, ctx, carry);
    ctx = res.context;
    carry = unfinishedTail(carry ? `${carry} ${l.text}` : l.text);
    const first = res.detections[0];
    if (first?.ref.verseStart !== undefined) current = { book: first.ref.book, chapter: first.ref.chapter, verse: first.ref.verseStart };
    if (!res.detections.length) {
      const places = { current, named: ctx.book !== undefined && ctx.chapter !== undefined ? { book: ctx.book, chapter: ctx.chapter } : null, recent: [], misspoke: null };
      const q = recogniseQuote(indexes, withLineBefore(last, l.text), places, l.text);
      if (q) {
        quoted.add(l.seq);
        current = { book: q.hit.book, chapter: q.hit.chapter, verse: q.hit.verse };
        ctx = contextAfterReading(ctx, { ref: { book: q.hit.book, chapter: q.hit.chapter }, confidence: q.confidence });
      }
    }
    last = l.text;
  }
  t.tick(Number.MAX_SAFE_INTEGER / 2);
  const cueLines = emitted.map((p) => {
    let at = -1;
    for (const l of s.lines) if (l.seq <= p.seq && findCue(l.text, null, p.number - 1)?.number === p.number) at = l.seq;
    return at < 0 ? p.seq : at;
  });
  const main = points.filter((r) => r.file === file && (r.role === "main_point" || r.role === "section")).map((r) => r.seq as number);
  const used = new Set<number>();
  for (const m of main) {
    const hit = cueLines.find((c) => Math.abs(c - m) <= 1 && !used.has(c));
    if (hit !== undefined) {
      tp++;
      used.add(hit);
    } else {
      fn++;
      errors.push(`missed point  ${file.slice(0, 40)} line ${m}: ${s.lines[m]?.text.slice(0, 80)}`);
    }
  }
  for (const c of cueLines) {
    if (used.has(c)) continue;
    fp++;
    const label = points.find((r) => r.file === file && r.seq === c) ?? points.find((r) => r.file === file && Math.abs(r.seq - c) <= 1);
    errors.push(`false point   ${file.slice(0, 40)} line ${c} (${label?.role ?? "unlabelled"}): ${s.lines[c]?.text.slice(0, 80)}`);
  }
  // Quotes: found among the verified ones, flagged among the false matches, missed.
  const truths = new Set(quotesTrue.filter((r) => r.file === file).map((r) => r.seq as number));
  const falses = new Set(quotesFalse.filter((r) => r.file === file).map((r) => r.seq as number));
  for (const seq of quoted) {
    if (truths.has(seq)) qFound++;
    else if (falses.has(seq)) qFalse++;
  }
  for (const seq of truths) if (!quoted.has(seq)) qMissed++;
}
const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : "–");
console.log(`\nSermon points (${files.length} held-out sermons, hand-labelled):`);
console.log(`  found ${tp} of ${tp + fn} main points, ${fp} false: precision ${pct(tp, tp + fp)}, recall ${pct(tp, tp + fn)}`);
console.log(`Quotes (verified word by word against the verse):`);
console.log(`  ${qFound} verified quotes found, ${qMissed} not; ${qFalse} known false matches flagged: precision ${pct(qFound, qFound + qFalse)}`);
console.log(`\n${errors.join("\n")}`);
