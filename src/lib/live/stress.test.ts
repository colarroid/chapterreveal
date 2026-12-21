// Stress test (2026-12-19): each way preachers signpost points and announce a title, in a small made-up sermon,
// replayed with the line break at every word, without punctuation, with a filler, after "so", and with numbers
// misheard ("Number to", "Number tree"). Found before any church met them: "So number one…", "And secondly…",
// "The first one, uh, is…" and the misheard numbers went unheard. Made-up words only, no transcript.
import { describe, expect, it } from "vitest";
import { PointTracker, type HeardPoint } from "./sermon-points";
import { TitleTracker, type HeardTitle } from "./sermon-title";

const FILLER = [
  "And the Bible tells us that God is faithful to every one of his promises.",
  "So we hold on to what he has said, whatever we are going through.",
  "Are you with me this morning? Somebody say amen.",
  "Let me explain this a little more so we understand it well.",
];
const POINTS = ["we must guard our hearts with all diligence", "we must renew our minds daily", "we must walk in love toward others"];

/** Point signposts: three in order, each a function of the point's words. */
const FAMILIES: Record<string, [(x: string) => string, (x: string) => string, (x: string) => string]> = {
  "number one": [(x) => `Number one, ${x}.`, (x) => `Number two, ${x}.`, (x) => `Number three, ${x}.`],
  "point number one": [(x) => `Point number one, ${x}.`, (x) => `Point number two, ${x}.`, (x) => `Point number three, ${x}.`],
  "the first point is": [(x) => `The first point is that ${x}.`, (x) => `The second point is that ${x}.`, (x) => `The third point is that ${x}.`],
  "my first point": [(x) => `My first point is that ${x}.`, (x) => `My second point is that ${x}.`, (x) => `My third point is that ${x}.`],
  firstly: [(x) => `Firstly, ${x}.`, (x) => `Secondly, ${x}.`, (x) => `Thirdly, ${x}.`],
  "the first key": [(x) => `The first key is that ${x}.`, (x) => `The second key is that ${x}.`, (x) => `The third key is that ${x}.`],
  "the first thing": [(x) => `The first thing is that ${x}.`, (x) => `The second thing is that ${x}.`, (x) => `The third thing is that ${x}.`],
  "the first one is": [(x) => `The first one is that ${x}.`, (x) => `The second one is that ${x}.`, (x) => `The third one is that ${x}.`],
  "and lastly": [(x) => `Number one, ${x}.`, (x) => `Number two, ${x}.`, (x) => `And lastly, ${x}.`],
  // Written down ahead of being heard (2026-12-21).
  "write this down": [(x) => `Write this down, number one, ${x}.`, (x) => `Write this down, number two, ${x}.`, (x) => `Write this down, number three, ${x}.`],
  "let's move to": [(x) => `Let's start with number one, ${x}.`, (x) => `Let's move on to number two, ${x}.`, (x) => `That brings me to number three, ${x}.`],
  "my next point": [(x) => `My first point is that ${x}.`, (x) => `My next point is that ${x}.`, (x) => `Another point is that ${x}.`],
  "the first ingredient": [(x) => `The first ingredient is that ${x}.`, (x) => `The second ingredient is that ${x}.`, (x) => `The third ingredient is that ${x}.`],
  "the next thing": [(x) => `Number one, ${x}.`, (x) => `And the next thing is that ${x}.`, (x) => `And then the final thing is that ${x}.`],
};

/** How a line can come out of the transcriber. */
const VARIANTS: Record<string, (s: string) => string> = {
  plain: (s) => s,
  "no punctuation": (s) => s.replace(/[.,?!]/g, "").toLowerCase(),
  "filler after the signpost": (s) => s.replace(/^((?:\w+ ){1,4}?(?:one|two|three|firstly|secondly|thirdly|lastly|is),?)/i, "$1 uh,"),
  "so before": (s) => (/^And\b/.test(s) ? s : `So ${s[0].toLowerCase()}${s.slice(1)}`),
  'mishearing "to"/"tree"': (s) => s.replace(/\bNumber two\b/i, "Number to").replace(/\bNumber three\b/i, "Number tree"),
};

function sermonLines(lines: string[], splitAt: number | null, signpostIdx: number) {
  // The signpost line split at a word boundary into two lines.
  return lines.flatMap((l, i) => {
    if (i !== signpostIdx || splitAt === null) return [l];
    const w = l.split(" ");
    if (splitAt <= 0 || splitAt >= w.length) return [l];
    return [w.slice(0, splitAt).join(" "), w.slice(splitAt).join(" ")];
  });
}

function runPoints(lines: string[]): HeardPoint[] {
  const heard: HeardPoint[] = [];
  const t = new PointTracker((p) => heard.push(p));
  let at = 0;
  for (const l of lines) {
    at += 4000;
    for (let x = at - 3000; x < at; x += 1000) t.tick(x);
    t.heard(l, at);
  }
  for (let x = at; x < at + 40_000; x += 1000) t.tick(x);
  return heard;
}

const failures = new Map<string, string[]>();
let cases = 0;
for (const [family, make] of Object.entries(FAMILIES)) {
  for (const [vname, v] of Object.entries(VARIANTS)) {
    // The sermon: filler, then each point with filler after it.
    const base: string[] = [...FILLER, ...FILLER];
    const signIdx: number[] = [];
    POINTS.forEach((pt, k) => {
      signIdx.push(base.length);
      base.push(v(make[k](pt)), ...FILLER, ...FILLER, ...FILLER);
    });
    for (let k = 0; k < 3; k++) {
      const words = base[signIdx[k]].split(" ").length;
      for (let split = 0; split < words; split++) {
        cases++;
        const lines = sermonLines(base, split || null, signIdx[k]);
        const got = runPoints(lines);
        const nums = got.flatMap((p) => (p.count ? Array.from({ length: p.count }, (_, i) => p.number + i) : [p.number]));
        if (nums.join(",") !== "1,2,3") {
          const key = `${family} / ${vname}`;
          const list = failures.get(key) ?? [];
          list.push(`point ${k + 1} split after word ${split}: got [${got.map((p) => p.label).join(", ")}] | "${base[signIdx[k]]}"`);
          failures.set(key, list);
        }
      }
    }
  }
}
describe("stress: every point signpost, split at every word, in every form", () => {
  it(`hears points 1, 2 and 3 in all ${cases} cases`, () => {
    expect([...failures.entries()].map(([k, l]) => `${k}: ${l[0]}`)).toEqual([]);
  });
});

// Titles.
const TITLE = "crossing over into transformation";
const CUES = [
  (x: string) => `So I titled this ${x}. ${x}.`,
  (x: string) => `The title of my sermon is simply this, ${x}.`,
  (x: string) => `My topic this evening is ${x}.`,
  (x: string) => `Today we'll be looking at ${x}. ${x}.`,
  (x: string) => `I want us to look at ${x}.`,
  (x: string) => `I want to talk to you about ${x}.`,
  (x: string) => `Our topic for this morning is ${x}.`,
  (x: string) => `I want to preach a sermon entitled ${x}.`,
  (x: string) => `So today's seminar is titled ${x}.`,
  (x: string) => `The topic before us is ${x}. ${x}.`,
  // Written down ahead of being heard (2026-12-21).
  (x: string) => `I've been asked to speak on ${x}.`,
  (x: string) => `The Lord laid it on my heart to speak on ${x}.`,
  (x: string) => `The topic given to me is ${x}.`,
  (x: string) => `Let me title this message ${x}.`,
  (x: string) => `I call this message ${x}.`,
  (x: string) => `Write this down as your title, ${x}.`,
  (x: string) => `We are starting a new series on ${x}.`,
  (x: string) => `This is part two of our series, ${x}.`,
  (x: string) => `Our discussion today is ${x}.`,
];
const tFail: string[] = [];
let tCases = 0;
for (const cue of CUES)
  for (const [vname, v] of Object.entries(VARIANTS)) {
    const line = v(cue(TITLE));
    const words = line.split(" ").length;
    for (let split = 0; split < words; split++) {
      tCases++;
      const lines = sermonLines([...FILLER, line, ...FILLER, ...FILLER], split || null, FILLER.length);
      const got: HeardTitle[] = [];
      const t = new TitleTracker((h) => got.push(h));
      let at = 0;
      for (const l of lines) {
        at += 4000;
        for (let x = at - 3000; x < at; x += 1000) t.tick(x);
        t.heard(l, at);
      }
      for (let x = at; x < at + 40_000; x += 1000) t.tick(x);
      if (!got.some((h) => h.text.toLowerCase().includes("crossing over"))) tFail.push(`${vname}, split after word ${split}: "${line}"`);
    }
  }
describe("stress: every title cue, split at every word, in every form", () => {
  it(`hears the title in all ${tCases} cases`, () => {
    expect(tFail).toEqual([]);
  });
});
