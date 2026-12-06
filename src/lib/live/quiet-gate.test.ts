import { describe, expect, it } from "vitest";
import { QuietGate, SentClock, rmsOf } from "./quiet-gate";

/** 100 ms of 16 kHz audio at about this RMS. */
function chunk(rms: number): ArrayBuffer {
  const s = new Int16Array(1600);
  const amp = Math.round(rms * 32768 * Math.SQRT2);
  for (let i = 0; i < s.length; i++) s[i] = Math.round(amp * Math.sin(i / 3));
  return s.buffer;
}

describe("near-silent audio isn't sent", () => {
  it("measures a chunk's level", () => {
    expect(rmsOf(chunk(0))).toBe(0);
    expect(rmsOf(chunk(0.05))).toBeCloseTo(0.05, 2);
  });

  it("silence held back; sound sent with the half second before it; two seconds more after it", () => {
    const g = new QuietGate();
    let t = 0;
    const sent: number[] = [];
    const feed = (rms: number, n: number) => {
      for (let i = 0; i < n; i++, t += 100) sent.push(g.take(chunk(rms), t).length);
    };
    feed(0, 30); // 3 s of a muted feed
    expect(sent.every((n) => n === 0)).toBe(true);
    sent.length = 0;
    feed(0.05, 1); // a word
    expect(sent[0]).toBe(6); // 500 ms before it, and it
    sent.length = 0;
    feed(0, 30);
    expect(sent.filter((n) => n > 0).length).toBe(20); // 2 s after it
  });

  it("a room's hum and soft speech are sent all along", () => {
    const g = new QuietGate();
    for (let t = 0; t < 10_000; t += 100) expect(g.take(chunk(0.004), t)).toHaveLength(1);
  });
});

describe("when sent audio was said", () => {
  it("counts each stretch from where it started", () => {
    const c = new SentClock();
    c.start(1_000_000);
    expect(c.at(2)).toBe(1_002_000);
    // 3 s sent, then a minute's silence left out.
    c.resume(3, 1_063_000);
    expect(c.at(2)).toBe(1_002_000);
    expect(c.at(4)).toBe(1_064_000);
  });

  it("no mark when nothing was left out", () => {
    const c = new SentClock();
    c.start(0);
    c.resume(5, 5000);
    expect(c.at(7)).toBe(7000);
  });
});
