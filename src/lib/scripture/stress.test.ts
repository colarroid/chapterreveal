// Scripture stress test (2026-12-19): each way a reference is said, in a sentence, heard line by line as the console
// hears it (the unfinished end carried over), with the line break at every word, without punctuation, with a filler
// and with common mishearings ("Roman", "Hebrew", "Psalms"). Each must be found, and no wrong verse go up first by
// the console's own rules (auto-show.ts). Found before any church met it: "Turn with me to Psalm" | "twenty three"
// was nothing, and "…Psalm" | "one twenty one verse one" Psalm 21:1. Public-domain KJV, no transcript.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readiness } from "@/lib/live/auto-show";
import { shapeOf, type Translation } from "./bible";
import { detectWithCarry, formatRef, unfinishedTail, type ParseContext } from "./parser";

const bible = shapeOf(JSON.parse(fs.readFileSync(path.join(__dirname, "../../../data/bibles/kjv.json"), "utf8")) as Translation);

/** [as said, the reference expected]. */
const REFS: [string, string][] = [
  ["John chapter three verse sixteen", "John 3:16"],
  ["John three sixteen", "John 3:16"],
  ["John 3:16", "John 3:16"],
  ["John chapter 3 verse 16", "John 3:16"],
  ["First Corinthians thirteen verse four", "1 Corinthians 13:4"],
  ["1 Corinthians 13:4", "1 Corinthians 13:4"],
  ["Psalm one hundred and twenty one verse one", "Psalm 121:1"],
  ["Psalm one twenty one verse one", "Psalm 121:1"],
  ["Psalm ninety one verse one", "Psalm 91:1"],
  ["Romans eight twenty eight", "Romans 8:28"],
  ["Romans chapter eight verse twenty eight", "Romans 8:28"],
  ["Genesis one verse one to three", "Genesis 1:1-3"],
  ["Second Timothy two fifteen", "2 Timothy 2:15"],
  ["Hebrews eleven verse one", "Hebrews 11:1"],
  ["Isaiah chapter forty verse thirty one", "Isaiah 40:31"],
  ["Philippians four thirteen", "Philippians 4:13"],
  ["Proverbs three verse five and six", "Proverbs 3:5-6"],
  ["Matthew six thirty three", "Matthew 6:33"],
  ["Ephesians chapter two verse eight", "Ephesians 2:8"],
  ["Jeremiah twenty nine eleven", "Jeremiah 29:11"],
  ["Joshua one verse nine", "Joshua 1:9"],
  ["Mark eleven twenty four", "Mark 11:24"],
  ["Psalm twenty three", "Psalm 23"],
  ["First John one nine", "1 John 1:9"],
  ["Third John verse two", "3 John 1:2"],
];
/** The sentence around it. */
const FRAMES = [(r: string) => `Turn with me to ${r}.`, (r: string) => `Let's read ${r}.`, (r: string) => `The Bible says in ${r} that God is faithful.`, (r: string) => `${r} says it plainly.`];
const VARIANTS: Record<string, (s: string) => string> = {
  plain: (s) => s,
  "no punctuation": (s) => s.replace(/[.,?!]/g, "").toLowerCase(),
  "filler after the book": (s) => s.replace(/\b(John|Corinthians|Psalm|Romans|Genesis|Timothy|Hebrews|Isaiah|Philippians|Proverbs|Matthew|Ephesians|Jeremiah|Joshua|Mark)\b/, "$1 uh"),
  "Roman/Hebrew/Philippian/Psalms": (s) => s.replace(/\bRomans\b/, "Roman").replace(/\bHebrews\b/, "Hebrew").replace(/\bPhilippians\b/, "Philippian").replace(/\bPsalm\b/, "Psalms"),
};
const FILLER = ["Good morning church, it is good to be in the house of the Lord.", "We thank God for this day and for his faithfulness."];

const notFound = new Map<string, string[]>();
const wrongFirst = new Map<string, string[]>();
let cases = 0;
for (const [said, want] of REFS)
  for (const frame of FRAMES)
    for (const [vname, v] of Object.entries(VARIANTS)) {
      const line = v(frame(said));
      const words = line.split(" ");
      for (let split = 0; split < words.length; split++) {
        cases++;
        const lines = [...FILLER, ...(split ? [words.slice(0, split).join(" "), words.slice(split).join(" ")] : [line]), ...FILLER];
        // As the console hears it: line by line, the unfinished end carried over; each line final.
        const heard: { label: string; confidence: number; shows: boolean }[] = [];
        let ctx: ParseContext = {};
        let carry: string | null = null;
        for (const text of lines) {
          const res = detectWithCarry(text, bible, ctx, carry);
          ctx = res.context;
          carry = unfinishedTail(carry ? `${carry} ${text}` : text);
          for (const d of res.detections) heard.push({ label: formatRef(d.ref), confidence: d.confidence, shows: readiness(text, d, bible, true) === "now" });
        }
        const key = `${said} / ${vname}`;
        const i = heard.findIndex((h) => h.label === want);
        if (i < 0) notFound.set(key, [...(notFound.get(key) ?? []), `split ${split}: heard [${heard.map((h) => h.label).join(", ")}] | "${line}"`]);
        // A range's first verse ("Genesis 1:1", then "Genesis 1:1-3") isn't a wrong verse: the screen stays on it.
        else if (heard.slice(0, i).some((h) => h.shows && !want.startsWith(`${h.label}-`))) wrongFirst.set(key, [...(wrongFirst.get(key) ?? []), `split ${split}: heard [${heard.map((h) => `${h.label}(${h.confidence.toFixed(2)}${h.shows ? " SHOWS" : ""})`).join(", ")}] | ${lines.slice(2, 4).join(" ⏎ ")}`]);
      }
    }
describe("stress: every way a reference is said, split at every word, in every form", () => {
  it(`finds it in all ${cases} cases`, () => {
    expect([...notFound.entries()].map(([k, l]) => `${k}: ${l[0]}`)).toEqual([]);
  });
  it("never puts a wrong verse up first", () => {
    expect([...wrongFirst.entries()].map(([k, l]) => `${k}: ${l[0]}`)).toEqual([]);
  });
});
