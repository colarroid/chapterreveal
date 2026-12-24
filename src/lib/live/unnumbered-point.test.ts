import { describe, expect, it } from "vitest";
import { PointTracker } from "./sermon-points";
import { samePoint, UnnumberedPoint, type UnnumberedHeard } from "./unnumbered-point";

/** Lines, each with the second it ended, then half a minute of quiet. */
const run = (lines: [number, string][], ctx = {}) => {
  const got: (UnnumberedHeard & { when: number })[] = [];
  let now = 0;
  const u = new UnnumberedPoint((p) => got.push({ ...p, when: now / 1000 }));
  for (const [s, text] of lines) {
    for (; now + 1000 < s * 1000; now += 1000) u.tick(now);
    now = s * 1000;
    u.heard(text, now, ctx);
  }
  for (let i = 0; i < 30; i++) u.tick((now += 1000));
  return got;
};
const said = (...lines: string[]) => run(lines.map((t, i) => [i * 4 + 1, t])).map((p) => p.said);

describe("UnnumberedPoint", () => {
  // The owner's test, 2026-12-24, as it was heard.
  it("hears a point announced without a number, as soon as it's said", () => {
    const got = run([[77, "what it takes to put up such a production"], [79, "And I think I even wanna So I want to make a point"], [84, "and that point is Just for do not work alone."], [89, "Alright? Now let's move on from that."]]);
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ said: "Just for do not work alone.", clear: true, when: 84 });
  });

  it("hears the other ways one is made", () => {
    expect(said("Let me make this point: God is faithful to his word.", "Amen.")).toEqual(["God is faithful to his word. Amen."]);
    expect(said("The point I want to stress here is that prayer changes us.")).toEqual(["prayer changes us."]);
    expect(said("So the point I I want to stress here is that", "it's a reminder to the people who have been faithful.")).toEqual(["it's a reminder to the people who have been faithful."]);
    expect(said("So my my point is, death is inevitable and every human being", "will pass through that point.")).toEqual(["death is inevitable and every human being will pass through that point."]);
    expect(said("Now, so my point is this, you don't need to wait for the new year.")).toEqual(["you don't need to wait for the new year."]);
    expect(said("I want to make a point and that point", "is do not walk alone.")).toEqual(["do not walk alone."]);
  });

  it("knows one said outright from one said in passing", () => {
    expect(run([[1, "But my point is, some of us is mindset."]])[0].clear).toBe(false);
    expect(run([[1, "The point I want to make is that God is good."]])[0].clear).toBe(true);
  });

  it("leaves other talk of points alone", () => {
    for (const t of [
      "There were challenges with my thesis that at some point I felt like it would be a miracle.",
      "The only prayer point I said is your life will not go that way.",
      "I wanted to make this point clear to you.",
      "Make it a point of duty to pray every day.",
      "At that point is where he met the angel of God.",
      "Every human being will pass through that point.",
      "The first point is do not walk alone.",
      "What is the point of all this shouting today?",
    ])
      expect(said(t), t).toEqual([]);
  });

  it("isn't heard inside a numbered point, a prayer, a story or the notices", () => {
    const line: [number, string][] = [[1, "My point is that God is good."]];
    for (const ctx of [{ numbered: true }, { praying: true }, { story: true }, { part: "notices" }]) expect(run(line, ctx)).toEqual([]);
  });

  it("gives way to a number said next", () => {
    const t = new PointTracker(() => {});
    const got: string[] = [];
    const u = new UnnumberedPoint((p) => got.push(p.said));
    ["I want to make a point. And the first point is", "do not walk alone."].forEach((x, i) => {
      t.heard(x, i * 3000);
      u.heard(x, i * 3000, { numbered: t.hearing });
    });
    for (let now = 4000; now < 30_000; now += 1000) u.tick(now);
    expect(got).toEqual([]);
  });
});

describe("samePoint", () => {
  it("knows a point said twice", () => {
    expect(samePoint("Just for do not walk alone", "Do not walk alone")).toBe(true);
    expect(samePoint("Do not walk alone", "God is faithful to his word")).toBe(false);
  });
});
