import { describe, expect, it } from "vitest";
import { QUIET_ANSWER_MS, QuietAsk } from "./quiet-ask";

const MIN = 60_000;
const limits = { quietMs: 10 * MIN, wordlessMs: 45 * MIN };
/** Checked every five seconds from `from` to `to`; the last answer. */
function run(q: QuietAsk, from: number, to: number, heard: { words: number; sound: number }) {
  let last: ReturnType<QuietAsk["check"]> = "on";
  for (let t = from; t <= to; t += 5_000) if ((last = q.check(t, heard, limits)) === "end") return { last, at: t };
  return { last, at: to };
}
const silent = { words: 0, sound: 0 };

describe("a service gone quiet", () => {
  it("is asked about after ten minutes, and ends five minutes later if nobody answers", () => {
    const q = new QuietAsk(0);
    expect(run(q, 0, 10 * MIN - 5_000, silent).last).toBe("on");
    expect(run(q, 10 * MIN, 14 * MIN, silent).last).toEqual({ asked: 10 * MIN });
    expect(run(q, 14 * MIN, 30 * MIN, silent)).toEqual({ last: "end", at: 10 * MIN + QUIET_ANSWER_MS });
  });
  it("'Yes' keeps it going, and it's asked again after another ten minutes", () => {
    const q = new QuietAsk(0);
    run(q, 0, 12 * MIN, silent);
    q.keep(12 * MIN);
    expect(run(q, 12 * MIN, 22 * MIN - 5_000, silent).last).toBe("on");
    expect(run(q, 22 * MIN, 23 * MIN, silent).last).toEqual({ asked: 22 * MIN });
  });
  it("sound heard takes the question away", () => {
    const q = new QuietAsk(0);
    run(q, 0, 12 * MIN, silent);
    expect(run(q, 12 * MIN, 13 * MIN, { words: 0, sound: 12 * MIN }).last).toBe("on");
  });
  it("loud praise with no words is asked about after 45 minutes", () => {
    const q = new QuietAsk(0);
    for (let t = 0; t < 45 * MIN; t += 5_000) expect(q.check(t, { words: 0, sound: t }, limits)).toBe("on");
    expect(q.check(45 * MIN, { words: 0, sound: 45 * MIN }, limits)).toEqual({ asked: 45 * MIN });
  });
  it("a laptop that slept for hours ends it on waking", () => {
    const q = new QuietAsk(0);
    run(q, 0, 2 * MIN, silent);
    expect(q.check(180 * MIN, silent, limits)).toBe("end");
  });
});
