import { describe, expect, it } from "vitest";
import { notASermon, partsAround, summariesOff } from "./sermon-check";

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

const at = (min: number) => new Date(Date.UTC(2026, 10, 1, 8, min)).toISOString();

describe("partsAround", () => {
  const services = [
    { id: "a", started_at: at(0), ended_at: at(20) },
    { id: "b", started_at: at(35), ended_at: at(60) },
    { id: "c", started_at: at(70), ended_at: at(90) },
    { id: "d", started_at: at(200), ended_at: at(230) },
  ];
  it("joins services close together, from any of them", () => {
    expect(partsAround(services, "a")).toEqual(["a", "b", "c"]);
    expect(partsAround(services, "c")).toEqual(["a", "b", "c"]);
  });
  it("leaves one far away alone", () => {
    expect(partsAround(services, "d")).toEqual(["d"]);
  });
  it("still answers for one it can't find", () => {
    expect(partsAround(services, "x")).toEqual(["x"]);
  });
  it("carries on past a service with no end yet", () => {
    expect(partsAround([{ id: "a", started_at: at(0), ended_at: null }, { id: "b", started_at: at(5), ended_at: at(9) }], "b")).toEqual(["b"]);
  });
});
