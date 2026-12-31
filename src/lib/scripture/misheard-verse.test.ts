import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { shapeOf, type Translation } from "./bible";
import { detect, formatRef, type ParseContext } from "./parser";

const bible = shapeOf(JSON.parse(fs.readFileSync(path.join(process.cwd(), "data/bibles/kjv.json"), "utf8")) as Translation);
const refs = (text: string, ctx?: ParseContext) => detect(text, bible, ctx).detections.map((d) => `${formatRef(d.ref)}${d.confidence >= 0.8 ? "" : " (card)"}`);

describe('"verse" misheard as "is"', () => {
  it.each([
    ["Exodus chapter five is seven.", "Exodus 5:7"],
    ["Revelation two is five.", "Revelation 2:5"],
    ["Matthew five is ten.", "Matthew 5:10"],
    ["Romans five is seventeen.", "Romans 5:17"],
    ["Luke the ninth chapter is forty six.", "Luke 9:46"],
    ["First Corinthians thirteen is four to seven.", "1 Corinthians 13:4-7"],
    ["Ephesians one was four to five. It says that", "Ephesians 1:4-5"],
  ])("%s", (said, ref) => expect(refs(said)).toEqual([ref]));

  it("the chapter of the book in hand", () => {
    expect(refs("Chapter five is seven.", { book: 1, chapter: 2 })).toEqual(["Exodus 5:7"]);
  });

  it("leaves a real \"is\" alone", () => {
    const verses = (t: string, ctx?: ParseContext) => detect(t, bible, ctx).detections.filter((d) => d.ref.verseStart !== undefined).map((d) => formatRef(d.ref));
    for (const t of ["Matthew five is forty eight verses.", "John three is one of my favourites.", "Psalm twenty three is six verses long.", "Page one is five.", "Three is four announcements", "One was five year old, one was two year old.", "Numbers one is two.", "Peter was sixteen.", "Psalm ninety one is a psalm of protection."])
      expect(verses(t, { book: 42, chapter: 3 }), t).toEqual([]);
  });
});
