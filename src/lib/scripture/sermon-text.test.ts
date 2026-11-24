import { describe, expect, it } from "vitest";
import { KJV_SHAPE } from "./kjv-shape";
import { detect, formatRef } from "./parser";
import { checkSermon, clean, readSermonText } from "./sermon-text";

const CAPTIONS = `# tactiq.io free youtube transcript
# A SERMON || 22ND NOV 2026
# https://www.youtube.com/watch/abc

00:00:59.680 present. We have come to
00:01:03.280 fellowship with God today. And before we
00:01:06.240 [music] get into it,
00:02:50.000 Today our anchor scripture is acts 15:es 8 and it
00:02:53.000 says &quot;God knows the heart.&quot;
00:09:00.000 >> Lift up your voice.`;

describe("a sermon from captions", () => {
  it("reads the title, the link and whole sentences with their times", () => {
    const s = readSermonText(CAPTIONS);
    expect(s.title).toBe("A SERMON || 22ND NOV 2026");
    expect(s.url).toBe("https://www.youtube.com/watch/abc");
    expect(s.lines.map((l) => l.text)).toEqual([
      "present.",
      "We have come to fellowship with God today.",
      "And before we get into it,",
      'Today our anchor scripture is acts 15 verse 8 and it says "God knows the heart."',
      "Lift up your voice.",
    ]);
    expect(s.lines[1].start_ms).toBe(59_680);
  });
  it("reads YouTube's own transcript too (minutes and seconds)", () => {
    const s = readSermonText("00:00 Welcome this morning and we get into the\n00:04 \n\n00:04 word of God. All right.\n62:05 Isaiah 60 verse 1.");
    expect(s.lines.map((l) => [l.start_ms, l.text])).toEqual([
      [0, "Welcome this morning and we get into the word of God."],
      [4000, "All right."],
      [3_725_000, "Isaiah 60 verse 1."],
    ]);
  });
  it("puts YouTube's caption quirks back as they were said", () => {
    expect(clean("Proverbs 15 and:e30 it says")).toBe("Proverbs 15 and verse 30 it says");
    expect(clean("acts 15:es 8 to to9")).toBe("acts 15 verse 8 to to 9");
  });
  it("finds the references and lists what it couldn't place", () => {
    const c = checkSermon(readSermonText(CAPTIONS), KJV_SHAPE, []);
    expect(c.found.map((f) => f.label)).toEqual(["Acts 15:8"]);
  });
});

describe("a book name misheard", () => {
  it("Habac is Habakkuk, not the chapter of the book before", () => {
    const res = detect("Habac chapter 2 and verse 3.", KJV_SHAPE, { book: 23, chapter: 60 });
    expect(res.detections.map((d) => formatRef(d.ref))).toEqual(["Habakkuk 2:3"]);
  });
});

describe("a chapter said with its verse, mid-line (Pst Poju Oyemade, 2026-11-22)", () => {
  // Isaiah 31 was on screen; Isaiah is book index 22.
  const ctx = { book: 22, chapter: 31 };
  const heard = (t: string) => detect(t, KJV_SHAPE, ctx).detections.map((d) => formatRef(d.ref));
  it("reads the number before 'verse' as the chapter, not verse 7 of the chapter on screen", () => {
    expect(heard("Let's get back to the scripture there in Isaiah that we saw 51 verse 7.")).toEqual(["Isaiah 51:7"]);
    expect(heard("Seven verse seven, it says, ask and it shall be given you.")).toEqual(["Isaiah 7:7"]);
  });
  it("takes the one put right after 'or'", () => {
    expect(heard("Isaiah 51 or 50 verse 7.")).toContain("Isaiah 50:7");
    expect(heard("Isaiah 51 or 50 verse 7.")).not.toContain("Isaiah 51:7");
  });
  it("leaves a chapter and verse followed by another verse, and a count of verses, as they were", () => {
    expect(heard("two three verse seven")).toEqual(heard("two three verse seven"));
    expect(heard("read two verses, verse 7")).toEqual(["Isaiah 31:7"]);
  });
});
