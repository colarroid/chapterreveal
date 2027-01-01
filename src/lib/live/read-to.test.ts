import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { shapeOf, type Translation } from "@/lib/scripture/bible";
import { detect } from "@/lib/scripture/parser";
import { readTo } from "./read-to";

const kjv: Translation = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../data/bibles/kjv.json"), "utf8"));
const shape = shapeOf(kjv);
const FIRST_CORINTHIANS = 45;
const up = { book: FIRST_CORINTHIANS, chapter: 9, verseStart: 25, verseEnd: 25 };
const heard = (text: string) => detect(text, shape, { book: FIRST_CORINTHIANS, chapter: 9 }).detections.map((d) => readTo(d, text, up).ref);

describe("reading on to a verse", () => {
  it("widens from the verse up now", () => {
    // Habitat's preacher, 28 October.
    expect(heard("I want us to read to verse twenty seven. Twenty five")[0]).toMatchObject({ verseStart: 25, verseEnd: 27 });
    expect(heard("let's read up to verse twenty seven")[0]).toMatchObject({ verseStart: 25, verseEnd: 27 });
    expect(heard("till verse twenty seven")[0]).toMatchObject({ verseStart: 25, verseEnd: 27 });
  });

  it("'read it to verse…' too (Hope Nation, 2026-12-31: Amos 9:15 went up alone)", () => {
    expect(heard("And we are gonna read it to verse twenty seven.")[0]).toMatchObject({ verseStart: 25, verseEnd: 27 });
    expect(heard("Let's read from there down to verse twenty seven.")[0]).toMatchObject({ verseStart: 25, verseEnd: 27 });
  });

  it("still jumps on \"go to verse\"", () => {
    expect(heard("go to verse twenty seven")[0]).toMatchObject({ verseStart: 27, verseEnd: 27 });
    expect(heard("verse twenty seven")[0]).toMatchObject({ verseStart: 27, verseEnd: 27 });
  });

  it("leaves an earlier verse, or one far off, as it is", () => {
    expect(heard("read to verse twenty")[0]).toMatchObject({ verseStart: 20, verseEnd: 20 });
  });
});
