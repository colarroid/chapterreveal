import { describe, expect, it } from "vitest";
import { UnknownSinging } from "./unknown";

// Lines like ones heard at a real service: a song nobody had added, and a pastor talking.
const song = [
  "Jesus is here to turn things right. Sooner or later.",
  "Sooner or later it will turn in my favour.",
  "It will turn, it will turn, it will turn.",
  "Jesus is here to turn things right. Sooner or later.",
  "Sooner or later it will turn in my favour.",
];
const talk = [
  "It might look difficult even for our nation. You know why?",
  "Have a prophetic word. He gave a prophetic word years ago.",
  "Righteousness is not like smoke coming out, it's you and I.",
  "I'm gonna give you two minutes to thank God for your one day.",
  "Another example of one day in the life of Joseph.",
];

describe("a song that isn't in ReedArk", () => {
  it("is noticed when unmatched lines repeat like singing", () => {
    const u = new UnknownSinging();
    song.forEach((l, i) => u.hear(l, false, i * 5000));
    expect(u.likely(25_000)).toBe(true);
  });

  it("isn't when it's someone talking", () => {
    const u = new UnknownSinging();
    talk.forEach((l, i) => u.hear(l, false, i * 5000));
    expect(u.likely(25_000)).toBe(false);
  });

  it("starts again when a known song is matched, and forgets old lines", () => {
    const u = new UnknownSinging();
    song.forEach((l, i) => u.hear(l, false, i * 5000));
    u.hear("a known song", true, 26_000);
    expect(u.likely(26_000)).toBe(false);
    const v = new UnknownSinging();
    song.forEach((l, i) => v.hear(l, false, i * 5000));
    expect(v.likely(10 * 60_000)).toBe(false);
  });

  it("offers each sentence once, in the order sung", () => {
    const u = new UnknownSinging();
    song.forEach((l, i) => u.hear(l, false, i * 5000));
    expect(u.draft().split("\n")).toEqual([
      "Jesus is here to turn things right.",
      "Sooner or later.",
      "Sooner or later it will turn in my favour.",
      "It will turn, it will turn, it will turn.",
    ]);
  });
});
