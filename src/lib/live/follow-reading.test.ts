import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { Translation } from "@/lib/scripture/bible";
import { FollowReading } from "./read-along";

const kjv: Translation = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../public/bibles/kjv.json"), "utf8"));
const PSALMS = 18;
const psalm3 = [1, 2, 3, 4, 5].map((v) => kjv.books[PSALMS][2][v - 1]);
const wordsOf = (t: string) => t.split(" ");

/**
 * The console following a reading, as in scriptures/console.tsx, the
 * transcriber's lines arriving word by word. Returns, for each verse that
 * went up after the first, the line and the word within it that it went up on.
 */
function follow(verses: string[], lines: string[]) {
  let index = 0;
  let f: FollowReading | null = null;
  const up: { verse: number; line: number; word: number }[] = [];
  lines.forEach((line, li) => {
    const ws = line.split(" ");
    for (let i = 1; i <= ws.length; i++) {
      if (index >= verses.length - 1) return;
      f ??= new FollowReading(verses[index], verses[index + 1], verses[index + 2] ?? null, verses[index - 1] ?? null);
      // As the console passes it: the last finished line, then the line so far.
      const on = f.heard(`${lines[li - 1] ?? ""} ${ws.slice(0, i).join(" ")}`);
      if (on) {
        index += on;
        f = null;
        up.push({ verse: index + 1, line: li, word: i });
      }
    }
  });
  return up;
}

/** Where the second-to-last word of each verse falls, reading `verses` one line per verse. */
const secondToLast = (verses: string[]) => verses.map((v, i) => ({ verse: i + 2, line: i, word: wordsOf(v).length - 1 })).slice(0, -1);

describe("following a reading of Psalm 3:1-5", () => {
  it("puts each next verse up at the second-to-last word of the one before, the first verse too", () => {
    expect(follow(psalm3, psalm3)).toEqual(secondToLast(psalm3));
  });

  it("keeps a verse up while the preacher stops part way through to explain it, then goes on when the next is started", () => {
    const [v1, v2, v3, v4, v5] = psalm3.map(wordsOf);
    const half = Math.ceil(v3.length / 2);
    const lines = [
      v1.join(" "),
      v2.join(" "),
      v3.slice(0, half).join(" "),
      // Echoing the verse's own end ("mine head") as they explain it.
      "you see the psalmist is saying the lord is the one who holds my head high church when everything is falling apart he is your shield",
      v3.slice(half).join(" "),
      v4.join(" "),
      v5.join(" "),
    ];
    const up = follow(psalm3, lines);
    expect(up.map((u) => u.verse)).toEqual([2, 3, 4, 5]);
    // Verse 4: not on the explanation, nor at the end of verse 3 read after it, but as verse 4 is started.
    expect(up[2].line).toBe(5);
    expect(up[2].word).toBeLessThan(6);
  });

  it("a couple of misheard words don't stop it following", () => {
    const misheard = psalm3.map((v, i) => {
      const w = wordsOf(v);
      if (i === 2 || i === 3) w[Math.floor(w.length / 2)] = "wobble";
      if (i === 2) w[1] = "frankly";
      return w.join(" ");
    });
    expect(follow(psalm3, misheard)).toEqual(secondToLast(misheard));
  });
});

// Readings as the transcriber delivered them at Grace Assembly's tests on
// 2026-11-18, against the NKJV the church had up.
describe("readings from 2026-11-18", () => {
  it("Mark 3:2-3: verse 3 up as verse 2 ends, though it was read without its 'And'", () => {
    const mark3 = [
      "So they watched Him closely, whether He would heal him on the Sabbath, so that they might accuse Him.",
      "And He said to the man who had the withered hand, Step forward.",
      "Then He said to them, Is it lawful on the Sabbath to do good or to do evil, to save life or to kill? But they kept silent.",
    ];
    const up = follow(mark3, ["So they watched him closely.", "Whether he would heal him on the Sabbath.", "So that they might accuse him.", "Alright. Next, guys.", "He said to the man who had", "withered hand, step forward."]);
    // "accuse": the second-to-last word of verse 2.
    expect(up[0]).toEqual({ verse: 2, line: 2, word: 5 });
  });

  it("1 Timothy 1:7-9: each next verse up at the second-to-last word, misheard words and all", () => {
    const timothy1 = [
      "desiring to be teachers of the law, understanding neither what they say nor the things which they affirm.",
      "But we know that the law is good if one uses it lawfully,",
      "knowing this: that the law is not made for a righteous person, but for the lawless and insubordinate, for the ungodly and for sinners, for the unholy and profane, for murderers of fathers and murderers of mothers, for manslayers,",
    ];
    const up = follow(timothy1, [
      "Desiring to be teachers of the law,",
      "understanding neither work they say.",
      "Nor the things which they affirm.",
      "But we know what the law is good.",
      "So we know that the law is good.",
      "If one uses it lawfully.",
      "Knowing this,",
      "that the law is not made for a righteous person,",
    ]);
    expect(up).toEqual([
      { verse: 2, line: 2, word: 5 }, // "they", before "affirm"
      { verse: 3, line: 5, word: 4 }, // "it", before "lawfully"
    ]);
  });

  it("1 Peter 3:4-5: verse 5 up at 'of', before 'God'", () => {
    const peter3 = [
      "rather let it be the hidden person of the heart, with the incorruptible beauty of a gentle and quiet spirit, which is very precious in the sight of God.",
      "For in this manner, in former times, the holy women who trusted in God also adorned themselves, being submissive to their own husbands,",
      "as Sarah obeyed Abraham, calling him lord, whose daughters you are if you do good and are not afraid with any terror.",
    ];
    const up = follow(peter3, ["I read, rather, let it be", "the hidden person of the heart with the incorruptible beauty", "of a gentle and quiet spirit", "which is very precious in the sight", "of God.", "For in this manner,", "in former times, the only women who trust"]);
    expect(up[0]).toEqual({ verse: 2, line: 4, word: 1 });
  });
});
