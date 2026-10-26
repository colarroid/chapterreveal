import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { studyFrom, wordKey, wordSlide, type WordData } from "./words";

const data: WordData = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../public/bibles/words-1.json"), "utf8"));
const study = studyFrom(data);
const DEUTERONOMY = 4;
const JOHN = 42;

describe("word study", () => {
  it("finds the Hebrew behind an Old Testament word", () => {
    const strong = study.wordsIn(DEUTERONOMY, 8, 3).get("hunger");
    expect(strong).toBe("H7456");
    expect(study.entry(strong!)).toMatchObject({ lemma: "רָעֵב", lang: "hebrew", gloss: "be hungry" });
  });

  it("finds the Greek behind a New Testament word", () => {
    const strong = study.wordsIn(JOHN, 3, 16).get("loved");
    expect(strong).toBe("G25");
    expect(study.entry(strong!)).toMatchObject({ xlit: "agapaō", lang: "greek" });
  });

  it("matches words however they're written", () => {
    expect(study.wordsIn(DEUTERONOMY, 8, 3).get(wordKey("Hunger"))).toBe("H7456");
    expect(wordKey("father’s")).toBe("father's");
  });

  it("has nothing for a verse that isn't there", () => {
    expect(study.wordsIn(DEUTERONOMY, 99, 1).size).toBe(0);
  });

  it("makes a slide that steps on from its verse", () => {
    const slide = wordSlide(study.entry("H7456")!, "hunger", DEUTERONOMY, 8, 3, data.credit);
    expect(slide).toMatchObject({ kind: "word", label: "Deuteronomy 8:3", heading: "hunger", lines: [{ verse: 3 }] });
    expect(slide.copyright).toContain("STEPBible");
  });
});
