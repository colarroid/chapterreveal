import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { shapeOf, type Translation } from "./bible";
import { contextAfterWords, followupByWords } from "./followup-words";
import { detect, detectWithCarry, formatRef, type Detection, type ParseContext } from "./parser";

const kjv: Translation = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../data/bibles/kjv.json"), "utf8"));
const shape = shapeOf(kjv);
const text = (b: number, c: number, v: number) => kjv.books[b]?.[c - 1]?.[v - 1];

/** Lines heard one after another, as the console reads them: each reference found. */
function hear(lines: string[]): string[] {
  let ctx: ParseContext = {};
  const out: string[] = [];
  for (const line of lines) {
    const res = detectWithCarry(line, shape, ctx, null);
    let moved: Detection | undefined;
    const dets = res.detections.map((d) => {
      const m = followupByWords(d, line, ctx.recent, text);
      if (m !== d) moved = m;
      return m;
    });
    ctx = contextAfterWords(res.context, moved);
    out.push(...dets.map((d) => formatRef(d.ref)));
  }
  return out;
}

// The lines as the sermons had them (2026-12-01): a "verse N" after another passage was named in passing.
describe("a verse N, by its words", () => {
  it("goes to the recent chapter whose verse N its words are, and the next verse N follows it", () => {
    const heard = hear([
      "Paul said, circumcised Philippians 3:5, the eighth day, of the stock of Israel.",
      "Jesus said in Matthew 22:29, you err, not knowing the scriptures nor the power of God.",
      "Paul said, look at it again, verse eight, yea, doubtless, and I count all things but loss for the excellency of the knowledge of Christ Jesus.",
      "Verse nine, and be found in him.",
    ]);
    expect(heard).toEqual(["Philippians 3:5", "Matthew 22:29", "Philippians 3:8", "Philippians 3:9"]);
  });

  it("stays in the chapter last named when its words are that one's, or neither's, or there are none", () => {
    expect(hear(["Ephesians 4:17, this I say therefore.", "John 1:10, he was in the world.", "Verse 11, he came unto his own, and his own received him not."]).at(-1)).toBe("John 1:11");
    expect(hear(["Ephesians 4:17, this I say therefore.", "John 1:10, he was in the world.", "Verse 12, which is what I've been saying to you all along."]).at(-1)).toBe("John 1:12");
    expect(hear(["Ephesians 4:17, this I say therefore.", "John 1:10, he was in the world.", "Verse 19."]).at(-1)).toBe("John 1:19");
  });

  it("a gospel said by its writer's name is that book", () => {
    const ctx: ParseContext = { book: 54, chapter: 3 };
    expect(detect("At Mark's gospel chapter three and verse nine, and he spoke", shape, ctx).detections.map((d) => formatRef(d.ref))).toEqual(["Mark 3:9"]);
    expect(detect("Luke's Gospel chapter 1 verse 26, and in the sixth month", shape, ctx).detections.map((d) => formatRef(d.ref))).toEqual(["Luke 1:26"]);
  });
});
