import { describe, expect, it } from "vitest";
import { ASK_EVERY_MS, ASK_WINDOW_MS, HeardWindow, MIN_NEW_WORDS, cleanWhat, closestCue } from "./cues";

describe("HeardWindow", () => {
  it("keeps the last words and says when to ask", () => {
    const w = new HeardWindow();
    w.add("s1", "we thank God for his word this morning", 0);
    expect(w.due(ASK_EVERY_MS, 0)).toBe(true);
    w.asked();
    expect(w.due(ASK_EVERY_MS * 2, 0)).toBe(false);
    w.add("s1", "now ushers please come forward", ASK_WINDOW_MS + 1000);
    expect(w.since(ASK_WINDOW_MS, ASK_WINDOW_MS + 1000)).toBe("now ushers please come forward");
  });

  it("waits for enough new words and long enough", () => {
    const w = new HeardWindow();
    w.add("s1", "one two three", 0);
    expect(w.due(ASK_EVERY_MS, 0)).toBe(false);
    w.add("s1", Array(MIN_NEW_WORDS).fill("word").join(" "), 100);
    expect(w.due(ASK_EVERY_MS - 1, 0)).toBe(false);
    expect(w.due(ASK_EVERY_MS, 0)).toBe(true);
  });

  it("starts again for a new service", () => {
    const w = new HeardWindow();
    w.add("s1", "old words from the first service", 0);
    w.add("s2", "new", 10);
    expect(w.since(ASK_WINDOW_MS, 10)).toBe("new");
    expect(w.service).toBe("s2");
  });
});

describe("closestCue", () => {
  const v = (...xs: number[]) => {
    const a = Float32Array.from(xs);
    const n = Math.hypot(...xs);
    return a.map((x) => x / n);
  };
  const giving = { slideId: "giving", vectors: [v(1, 0.1, 0), v(0.9, 0.2, 0.1)] };
  const welcome = { slideId: "welcome", vectors: [v(0, 1, 0)] };

  it("picks the slide whose earlier moment is closest, when it's close and clear", () => {
    expect(closestCue(v(1, 0.15, 0.02), [giving, welcome], null)).toMatchObject({ slideId: "giving" });
  });
  it("nothing when nothing is close", () => {
    expect(closestCue(v(0, 0, 1), [giving, welcome], null)).toBeNull();
  });
  it("nothing when two slides are as close as each other", () => {
    // A second slide that went up after the same words (two Giving slides, say).
    expect(closestCue(v(1, 0.15, 0.02), [giving, { slideId: "giving-2", vectors: giving.vectors }], null)).toBeNull();
  });
  it("leaves out the slide that's up already", () => {
    expect(closestCue(v(1, 0.15, 0.02), [giving, welcome], "giving")).toBeNull();
  });
});

it("cleanWhat tidies a description", () => {
  expect(cleanWhat("  the offering,\n giving  ")).toBe("the offering, giving");
});
