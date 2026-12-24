import { describe, expect, it } from "vitest";
import { MOMENT_AGAIN_MS, MomentWatch, type HeardMoment } from "./moments";

const hear = (...lines: string[]) => {
  const w = new MomentWatch();
  return lines.map((l, i) => w.hear("s", l, i * 4000)).filter((m): m is HeardMoment => !!m);
};

describe("hearing a part of the service start", () => {
  it.each([
    ["Now let's package our offerings.", "offering"],
    ["It's time to honour the Lord with our substance.", "offering"],
    ["To give electronically, look at the screen.", "offering"],
    ["Let’s listen to the following announcements.", "announcements"],
    ["Just a quick announcement.", "announcements"],
    ["Do we have first timers in the house?", "first_timers"],
    ["If this is your first time worshipping with us, stand up.", "first_timers"],
    ["Let us celebrate our March birthday celebrants.", "birthdays"],
    ["If it was your birthday this week, please stand.", "birthdays"],
    ["Let us share the grace.", "closing"],
    ["Have a blessed week, everyone.", "closing"],
    ["We have three prayer points to pray.", "prayer"],
    ["We warmly welcome you to church.", "welcome"],
  ] as const)("%s", (line, moment) => expect(hear(line)).toEqual([moment]));

  it.each([
    "Abel brought an offering to God.",
    "He asked the man who took the offering.",
    "Faith is the substance of things hoped for.",
    "One day you will celebrate your birthday in peace.",
    "God is visiting us today.",
    "The angel brought the announcement to Mary",
    "Some prayer points take years.",
    "Good morning, church.",
    "Receive the grace of God.",
    "I did not drop my offering.",
  ])("not: %s", (line) => expect(hear(line)).toEqual([]));

  it("hears it across two lines", () => {
    expect(hear("Amen. It is time for us to give our", "offering unto the Lord.")).toEqual(["offering"]);
  });

  it("says it once while it goes on, and again much later", () => {
    const w = new MomentWatch();
    const line = "It's offering time.";
    expect([0, 60_000, 25 * 60_000].map((t) => w.hear("s", line, t))).toEqual(["offering", null, null]);
    expect(w.hear("s", line, 25 * 60_000 + MOMENT_AGAIN_MS + 1)).toBe("offering");
    expect(w.hear("another", line, 1)).toBe("offering");
  });

  it("the announcements, when both are said at once", () => {
    expect(hear("While we give our offerings, let's listen to the following announcements.")).toEqual(["announcements"]);
  });

  it("a welcome only opens a service", () => {
    const w = new MomentWatch();
    w.hear("s", "Hallelujah", 0);
    expect(w.hear("s", "You are welcome to church", 90 * 60_000)).toBeNull();
  });
});
