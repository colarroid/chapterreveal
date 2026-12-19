import { describe, expect, it } from "vitest";
import { asksForScreen, cleanTakeDown, isReading, isTalkedAbout, stem, TALK_MAX_MS, verseKeywords, versePhrases, waitingSince } from "./take-down";

const john316 = versePhrases([
  { text: "For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life." },
]);

describe("isReading", () => {
  it("hears the verse being read", () => {
    expect(isReading(john316, "turn with me, for God so loved the world that he gave")).toBe(true);
  });

  it("hears it read in today's words", () => {
    expect(isReading(john316, "that whosoever believes in him should not perish")).toBe(true);
  });

  it("only looks at the latest words", () => {
    const long = "for God so loved the world that he gave " + "and so church we need to understand grace today ".repeat(5);
    expect(isReading(john316, long)).toBe(false);
  });

  it("doesn't mistake preaching about it for reading it", () => {
    expect(isReading(john316, "God loves you, church. He gave everything so that you could live")).toBe(false);
    expect(isReading(john316, "the world will tell you otherwise")).toBe(false);
  });

  it("does nothing without a verse", () => {
    expect(isReading(new Set(), "for God so loved the world")).toBe(false);
  });
});

describe("cleanTakeDown", () => {
  it("defaults to when the preacher moves on, after 60 seconds", () => {
    expect(cleanTakeDown(undefined)).toEqual({ mode: "moves_on", seconds: 60 });
    expect(cleanTakeDown({ take_down: "sometimes", take_down_seconds: "x" })).toEqual({ mode: "moves_on", seconds: 60 });
  });

  it("keeps a valid choice and bounds the wait", () => {
    expect(cleanTakeDown({ take_down: "time", take_down_seconds: 90 })).toEqual({ mode: "time", seconds: 90 });
    expect(cleanTakeDown({ take_down: "manual", take_down_seconds: 2 })).toEqual({ mode: "manual", seconds: 10 });
    expect(cleanTakeDown({ take_down_seconds: 5000 }).seconds).toBe(600);
  });
});

describe("the preacher asking for the verse back", () => {
  it.each([
    "Where is this, sir?",
    "Alright. Please, can you look at screen?",
    "Look at the screen, church",
    "It's not showing",
    "Media, put it back up",
    // From real services.
    "bring it back, sir.",
    "Bring it back please.",
    "Media, put it back on for me. Thank you.",
    "Please put it back on the screen.",
    "Can you show that again?",
    "Let's see that one more time.",
    "Can we see it again",
    "Put that back up",
  ])("%s", (line) => expect(asksForScreen(line)).toBe("any"));

  it.each([
    ["Please put that scripture back.", "scripture"],
    ["Can we see the verse again", "scripture"],
    ["Bring the point back up", "point"],
    ["Show the second point again", "point"],
    ["Put the title back on the screen", "title"],
    ["let's see the topic one more time", "title"],
  ])("%s", (line, kind) => expect(asksForScreen(line)).toBe(kind));

  it.each([
    "Write the amount, write your phone number.",
    "Where is your faith?",
    "I saw it on TV",
    // Real services: notices, a new verse asked for, talk.
    "Simply scan the QR code on your screen",
    "Our account details are displayed on the screen.",
    "Psalm 69:34. Put it on the screen.",
    "understand that where is it from?",
    "Before you put them back in your bag, please follow",
    "God said, bring it back from the dead",
    "Let's sing it one more time",
    "Show it to your neighbour",
  ])("not: %s", (line) => expect(asksForScreen(line)).toBeNull());
});

// SOGIZ, 8 November 2026: Acts 20:35 taught on for minutes after it was read.
describe("a verse still being taught on", () => {
  const acts = verseKeywords([{ text: "I have shewed you all things, how that so labouring ye ought to support the weak, and to remember the words of the Lord Jesus, how he said, It is more blessed to give than to receive." }]);

  it("is heard in the preacher's own words", () => {
    expect(isTalkedAbout(acts, "So when you receive, you are blessed. Are you hearing me?")).toBe(true);
    expect(isTalkedAbout(acts, "Support the weak in your church.")).toBe(true);
  });

  // SOGIZ, 15:53: Acts 20:35 taught as giving and receiving.
  it("is heard in other forms of the verse's words", () => {
    expect(isTalkedAbout(acts, "Check your giving. If what you are receiving is not matching up")).toBe(true);
    expect(stem("giving")).toBe(stem("give"));
    expect(stem("received")).toBe(stem("receive"));
    expect(stem("blessing")).toBe(stem("blessed"));
  });

  it("is not heard from words every sermon uses", () => {
    expect(isTalkedAbout(acts, "The Lord Jesus said that you should come to him")).toBe(false);
    expect(isTalkedAbout(acts, "Let us turn to the next thing")).toBe(false);
  });

  it("holds the wait while it's talked about, but not forever", () => {
    const t = { since: 0, readAt: 10_000, namedAt: 0, talkedAt: 200_000 };
    expect(waitingSince(t, "moves_on")).toBe(200_000);
    expect(waitingSince({ ...t, talkedAt: 10_000 + TALK_MAX_MS }, "moves_on")).toBe(10_000);
    expect(waitingSince({ ...t, namedAt: 300_000, talkedAt: 400_000 }, "moves_on")).toBe(400_000);
    expect(waitingSince(t, "time")).toBe(0);
  });
});

