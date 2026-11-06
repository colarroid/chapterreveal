import { describe, expect, it } from "vitest";
import { endOf, joinByRules, notASermon, partsAround, repeatedShare, startOf, summariesOff } from "./sermon-check";

// Distinct lines of ordinary preaching, long enough to pass.
const preaching = Array.from({ length: 80 }, (_, i) => `line ${i} the word of god is with you and we will pray for this church in the name of jesus`).join("\n");

describe("notASermon", () => {
  it("passes a sermon", () => {
    expect(notASermon(preaching)).toBeNull();
  });
  it("stops something too short", () => {
    expect(notASermon("the lord is good")).toContain("Too little");
  });
  it("stops speech the transcriber couldn't follow", () => {
    const noise = Array.from({ length: 80 }, (_, i) => `ori${"x".repeat(i % 5)} wa bami kolo ade sibe tuntun oluwa mi gbogbo nkan yi dara pupo gan an o`).join("\n");
    expect(notASermon(noise)).toContain("clear speech");
  });
  it("stops singing that repeats its lines", () => {
    const song = Array.from({ length: 200 }, () => "you are the god of my life and i will sing to the lord").join("\n");
    expect(notASermon(song)).toContain("repeated lines");
  });
  it("stops talk that isn't about faith", () => {
    const talk = Array.from({ length: 80 }, (_, i) => `item ${i} the meeting is on monday and we have to bring the chairs to the hall`).join("\n");
    expect(notASermon(talk)).toContain("read like a sermon");
  });
});

describe("summariesOff", () => {
  it("waits for a church's first four hours", () => {
    expect(summariesOff({}, 3.9 * 3600)).toContain("4 hours");
    expect(summariesOff({}, 4 * 3600)).toBeNull();
  });
  it("stays off for a church switched off, however much it's used", () => {
    expect(summariesOff({ sermon_summaries: false }, 100 * 3600)).toContain("switched off");
  });
  it("copes with no settings", () => {
    expect(summariesOff(null, 5 * 3600)).toBeNull();
  });
});

const MIN = 60_000;
// A different word for each number, in letters: the check reads letters only.
const word = (n: number) => n.toString().replace(/\d/g, (d) => "abcdefghij"[Number(d)]);
const said = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => word(from + i)).join(" ");

describe("joinByRules", () => {
  it("joins a quick stop and start", () => {
    expect(joinByRules(said(0, 50), said(50, 100), 3 * MIN)).toBe("same");
  });
  it("keeps services hours apart separate", () => {
    expect(joinByRules(said(0, 50), said(50, 100), 3 * 60 * MIN)).toBe("different");
  });
  it("asks about the gaps in between", () => {
    expect(joinByRules(said(0, 50), said(50, 100), 40 * MIN)).toBe("ask");
  });
  it("sees the same sermon preached again, however close", () => {
    expect(joinByRules(said(0, 100), said(10, 90), 3 * MIN)).toBe("different");
    expect(joinByRules(said(0, 100), said(10, 90), 40 * MIN)).toBe("different");
  });
  it("isn't fooled by a verse read in both", () => {
    expect(repeatedShare(said(0, 100), `${said(0, 12)} ${said(200, 300)}`)).toBeLessThan(0.2);
  });
});

describe("endOf and startOf", () => {
  it("take words from each end", () => {
    expect(endOf("a b c d", 2)).toBe("c d");
    expect(startOf("a b c d", 2)).toBe("a b");
  });
});

const at = (min: number) => new Date(Date.UTC(2026, 10, 1, 8, min)).toISOString();

describe("partsAround", () => {
  const services = [
    { id: "a", started_at: at(0), ended_at: at(20) },
    { id: "b", started_at: at(35), ended_at: at(60) },
    { id: "c", started_at: at(70), ended_at: at(90) },
    { id: "d", started_at: at(200), ended_at: at(230) },
  ];
  const near = async (a: { ended_at: string | null }, b: { started_at: string }) => new Date(b.started_at).getTime() - new Date(a.ended_at!).getTime() <= 30 * MIN;
  it("walks both ways from any of them", async () => {
    expect(await partsAround(services, "a", near)).toEqual(["a", "b", "c"]);
    expect(await partsAround(services, "c", near)).toEqual(["a", "b", "c"]);
  });
  it("leaves one apart alone", async () => {
    expect(await partsAround(services, "d", near)).toEqual(["d"]);
  });
  it("still answers for one it can't find", async () => {
    expect(await partsAround(services, "x", near)).toEqual(["x"]);
  });
});
