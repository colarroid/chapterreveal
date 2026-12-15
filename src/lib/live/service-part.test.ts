import { describe, expect, it } from "vitest";
import { PointTracker, type HeardPoint } from "./sermon-points";
import { ServicePartWatch, type ServicePart } from "./service-part";
import { TitleTracker, type HeardTitle } from "./sermon-title";

/** Each line's part, a few seconds apart. */
function parts(lines: string[]): ServicePart[] {
  const w = new ServicePartWatch();
  return lines.map((l, i) => {
    w.hear(l, i * 5_000);
    return w.part(i * 5_000);
  });
}

describe("ServicePartWatch", () => {
  it("hears a testimony, and the sermon again when it takes over", () => {
    expect(
      parts([
        "I'm going to read through a few testimonies this morning and the first one is from Ivonne.",
        "Last year October we attended our very first reboot camp.",
        "I want to thank God for healing me.",
      ]),
    ).toEqual(["testimony", "testimony", "testimony"]);
    const w = new ServicePartWatch();
    w.hear("My testimony is that of transformation and healing.", 0);
    w.hear("Let's open our Bibles to Matthew chapter 12.", 60_000);
    expect(w.part(60_000)).toBe("sermon");
  });

  it("hears the offering, the altar call and the announcements by their own words", () => {
    expect(parts(["We're about to pray over the end of year sacrifice."])).toEqual(["offering"]);
    expect(parts(["An altar call is a call to make it right with Jesus.", "The altar call is for two groups of people."])).toEqual(["altar_call", "altar_call"]);
    expect(parts(["Do we have some announcements?"])).toEqual(["notices"]);
  });

  it.each([
    "That we can sow as seed.",
    "It said give thanks to God for he is good.",
    "My testimony will be bigger than your own.",
    "You give your life to Christ.",
    "Be born again.",
    "This is my account number 00.",
    "Please understand the principle of giving.",
  ])("a sermon saying '%s' is still the sermon", (line) => {
    expect(parts([line, line, line, line])).toEqual(["sermon", "sermon", "sermon", "sermon"]);
  });

  it("ends a part once its words stop", () => {
    const w = new ServicePartWatch();
    w.hear("Do we have some announcements?", 0);
    w.hear("And now the word.", 5 * 60_000);
    expect(w.part(5 * 60_000)).toBe("sermon");
  });
});

describe("points and titles outside the sermon", () => {
  const hear = (lines: string[]) => {
    const points: HeardPoint[] = [];
    const titles: HeardTitle[] = [];
    const t = new PointTracker((p) => points.push(p));
    const tt = new TitleTracker((h) => titles.push(h));
    const w = new ServicePartWatch();
    lines.forEach((l, i) => {
      const at = i * 8_000;
      w.hear(l, at);
      t.heard(l, at, { part: w.part(at) });
      tt.heard(l, at, w.part(at));
    });
    for (let at = lines.length * 8_000; at < lines.length * 8_000 + 40_000; at += 1_000) {
      t.tick(at);
      tt.tick(at);
    }
    return { points, titles };
  };

  it("a testimony's 'Number one' isn't a sermon point (Apostle Joshua Selman, 2026-12-13)", () => {
    expect(hear(["My testimony is that of transformation and healing.", "I could not scream. I couldn't shout for help.", "Number one, my door was locked. Even if anybody was to come in."]).points).toEqual([]);
  });

  it("nor the offering's", () => {
    expect(hear(["We're about to pray over the end of year sacrifice.", "There are three motives behind this.", "Number one, the end of year sacrifice is a representation of our love for God."]).points).toEqual([]);
  });

  it("a testimony 'titled…' isn't the sermon's title, and a clear cue there can't go up on its own", () => {
    const { titles } = hear(["This testimony is from Valerie.", "It is titled God's faithfulness. God has been good to me."]);
    expect(titles.every((t) => !t.strong)).toBe(true);
  });
});
