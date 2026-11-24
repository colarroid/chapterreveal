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
