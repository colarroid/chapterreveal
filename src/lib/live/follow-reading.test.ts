import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { Translation } from "@/lib/scripture/bible";
import { FollowReading } from "./read-along";

const kjv: Translation = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../public/bibles/kjv.json"), "utf8"));
const PSALMS = 18;
const psalm3 = [1, 2, 3, 4, 5].map((v) => kjv.books[PSALMS][2][v - 1]);

/**
 * The console following a reading, as in scriptures/console.tsx: `speech` is
 * what the preacher says, word by word, `msPerWord` apart (or a pause before
 * a word, `{ pause }`). Returns, for each verse that went up after the first,
 * the word of the speech it went up on.
 */
function follow(verses: string[], speech: (string | { pause: number })[], msPerWord = 400) {
  let index = 0;
  let flowed = false;
  let now = 0;
  let f: FollowReading | null = null;
  const heard: string[] = [];
  const upAt: { verse: number; word: number }[] = [];
  let word = 0;
  for (const s of speech) {
    if (typeof s !== "string") {
      now += s.pause;
      continue;
    }
    now += msPerWord;
    heard.push(s);
    word++;
    if (index >= verses.length - 1) continue;
    f ??= new FollowReading(verses[index], verses[index + 1], verses[index + 2] ?? null, flowed, now, verses[index - 1] ?? null);
    const on = f.heard(heard.slice(-15).join(" "), now);
    if (on) {
      index += on;
      flowed = true;
      f = null;
      upAt.push({ verse: index + 1, word });
    }
  }
  return upAt;
}

const wordsOf = (t: string) => t.split(" ");

describe("following a reading of Psalm 3:1-5", () => {
  it("read straight through: each verse after the second goes up as the one before nears its end", () => {
    const speech = psalm3.flatMap(wordsOf);
    const up = follow(psalm3, speech);
    // Where each verse starts in the speech (1-based word numbers).
    const starts: number[] = [];
    psalm3.reduce((n, v) => (starts.push(n + 1), n + wordsOf(v).length), 0);
    expect(up.map((u) => u.verse)).toEqual([2, 3, 4, 5]);
    // The first verse waits for the reader to start verse 2 (a word or two in).
    expect(up[0].word).toBeGreaterThanOrEqual(starts[1]);
    // Then, flowing, each goes up before its first word: by the verse before's second-to-last word.
    for (const u of up.slice(1)) expect(u.word).toBeLessThan(starts[u.verse - 1]);
  });

  it("stopping part way through verse 3 to explain it keeps verse 3 up until verse 4 is started", () => {
    const [v1, v2, v3, v4, v5] = psalm3.map(wordsOf);
    const half = Math.ceil(v3.length / 2);
    const explaining = "you see the psalmist is saying the lord is the one who holds my head high church when everything around you is falling apart he is your shield".split(" ");
    const speech = [...v1, ...v2, ...v3.slice(0, half), ...explaining, { pause: 2000 }, ...v3.slice(half), { pause: 1500 }, ...v4, ...v5];
    const up = follow(psalm3, speech);
    const v4Up = up.find((u) => u.verse === 4)!;
    const v4Start = v1.length + v2.length + v3.length + explaining.length + 1;
    expect(v4Up.word).toBeGreaterThanOrEqual(v4Start);
  });

  it("a couple of misheard words don't stop it following", () => {
    const misheard = psalm3.map((v, i) => {
      const w = wordsOf(v);
      if (i === 2 || i === 3) w[Math.floor(w.length / 2)] = "wobble";
      if (i === 2) w[1] = "frankly";
      return w;
    });
    const starts: number[] = [];
    misheard.reduce((n, w) => (starts.push(n + 1), n + w.length), 0);
    const up = follow(psalm3, misheard.flat());
    expect(up.map((u) => u.verse)).toEqual([2, 3, 4, 5]);
    for (const u of up.slice(1)) expect(u.word).toBeLessThan(starts[u.verse - 1]);
  });
});

/**
 * A reading as the transcriber delivered it on 2026-11-18 (Grace Assembly's
 * tests): line by line, each line's words arriving one by one as it was
 * heard. Returns the line each verse after the first went up on.
 */
function followLines(verses: string[], lines: string[]) {
  let index = 0;
  let flowed = false;
  let now = 0;
  let f: FollowReading | null = null;
  const up: { verse: number; line: number }[] = [];
  lines.forEach((line, li) => {
    const ws = line.split(" ");
    for (let i = 1; i <= ws.length; i++) {
      now += 350;
      if (index >= verses.length - 1) return;
      f ??= new FollowReading(verses[index], verses[index + 1], verses[index + 2] ?? null, flowed, now, verses[index - 1] ?? null);
      const on = f.heard(ws.slice(0, i).join(" "), now);
      if (on) {
        index += on;
        flowed = true;
        f = null;
        up.push({ verse: index + 1, line: li });
      }
    }
  });
  return up;
}

// NKJV, as the church had it.
const mark3 = [
  "So they watched Him closely, whether He would heal him on the Sabbath, so that they might accuse Him.",
  "And He said to the man who had the withered hand, Step forward.",
  "Then He said to them, Is it lawful on the Sabbath to do good or to do evil, to save life or to kill? But they kept silent.",
];
const timothy1 = [
  "desiring to be teachers of the law, understanding neither what they say nor the things which they affirm.",
  "But we know that the law is good if one uses it lawfully,",
  "knowing this: that the law is not made for a righteous person, but for the lawless and insubordinate, for the ungodly and for sinners, for the unholy and profane, for murderers of fathers and murderers of mothers, for manslayers,",
];

describe("readings from 2026-11-18 that didn't move on", () => {
  it("Mark 3:2-3: verse 3 read without its 'And'", () => {
    const up = followLines(mark3, ["So they watched him closely.", "Whether he would heal him on the Sabbath.", "So that they might accuse him.", "Alright. Next, guys.", "He said to the man who had", "withered hand, step forward."]);
    expect(up[0]).toEqual({ verse: 2, line: 4 });
  });

  it("1 Timothy 1:7-9: 'that' heard as 'what', and 'But' as 'So'", () => {
    const up = followLines(timothy1, [
      "Desiring to be teachers of the law,",
      "understanding neither work they say.",
      "Nor the things which they affirm.",
      "But we know what the law is good.",
      "So we know that the law is good.",
      "If one uses it lawfully.",
      "Knowing this,",
      "that the law is not made for a righteous person,",
    ]);
    expect(up.map((u) => u.verse)).toEqual([2, 3]);
    expect(up[0].line).toBe(3);
  });

  it("1 Peter 3:4-5: a pause after verse 4, then verse 5 begun with 'For'", () => {
    const peter3 = [
      "rather let it be the hidden person of the heart, with the incorruptible beauty of a gentle and quiet spirit, which is very precious in the sight of God.",
      "For in this manner, in former times, the holy women who trusted in God also adorned themselves, being submissive to their own husbands,",
      "as Sarah obeyed Abraham, calling him lord, whose daughters you are if you do good and are not afraid with any terror.",
    ];
    const up = followLines(peter3, [
      "I read, rather, let it be",
      "the hidden person of the heart with the incorruptible beauty",
      "of a gentle and quiet spirit",
      "which is very precious in the sight",
      "of God.",
      "For in this manner,",
      "in former times, the only women who trust",
    ]);
    expect(up[0]).toEqual({ verse: 2, line: 5 });
  });
});

