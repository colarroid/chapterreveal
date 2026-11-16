import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { studyFrom, type WordData } from "@/lib/scripture/words";
import { findLexiconRequest, findWordRequest } from "./word-request";

const data: WordData = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../public/bibles/words-1.json"), "utf8"));
const study = studyFrom(data);
const entry = (s: string) => study.entry(s);
const DEUTERONOMY = 4;
const JOHN = 42;
const FIRST_CORINTHIANS = 45;
const deut83 = [{ verse: 3, words: study.wordsIn(DEUTERONOMY, 8, 3) }];
const ask = (text: string, verses = deut83) => findWordRequest(text, verses, entry);

describe("hearing a preacher ask about a word", () => {
  it("finds the word asked about", () => {
    expect(ask("what does hunger mean in the Hebrew")).toEqual({ english: "hunger", strong: "H7456", verse: 3 });
    expect(ask("now the word humbled here, in the original")).toMatchObject({ english: "humbled", strong: "H6031" });
    expect(ask("In the Hebrew, the word for bread is lechem")).toMatchObject({ english: "bread", strong: "H3899" });
  });

  it("needs Hebrew, Greek or the original said", () => {
    expect(ask("what does hunger mean to you this morning")).toBeNull();
    expect(ask("man shall not live by bread alone")).toBeNull();
  });

  it("only takes words from the verse on screen", () => {
    expect(ask("what does grace mean in the Hebrew")).toBeNull();
    expect(ask("the Hebrew word in this verse is beautiful")).toBeNull();
  });

  it("takes the latest request", () => {
    expect(ask("we saw manna in the Hebrew. Now what does bread mean in the Hebrew")).toMatchObject({ english: "bread" });
  });

  it("hears the Greek word said aloud", () => {
    const cor = [{ verse: 4, words: study.wordsIn(FIRST_CORINTHIANS, 13, 4) }];
    expect(ask("the Greek word there is agape", cor)).toMatchObject({ english: "charity", strong: "G26" });
  });

  it("hears the words CLC Maryland's preacher used", () => {
    const SAMUEL = 8;
    const HEBREWS = 57;
    // "Hebrews" for "Hebrew", and the head of "lamp of God".
    expect(ask("Lamp of God in Greek, Hebrews.", [{ verse: 3, words: study.wordsIn(SAMUEL, 3, 3) }])).toMatchObject({ english: "lamp" });
    expect(ask("Let us see bread in Hebrews")).toMatchObject({ english: "bread" });
    // "sin" misheard for "seen".
    const heb = [{ verse: 1, words: study.wordsIn(HEBREWS, 11, 1) }];
    expect(ask("Can we see the Greek of sin", heb)).toMatchObject({ english: "seen" });
    expect(ask("We see the Greek of evidence?", heb)).toMatchObject({ english: "evidence" });
  });

  it("doesn't take the book of Hebrews for the language", () => {
    expect(ask("turn with me to Hebrews eleven one and the bread")).toBeNull();
    // Habitat, 2026-11-15: the chapter came in the next line.
    expect(ask("Our prayer is taken from the Hebrews. And the bread")).toBeNull();
  });

  it("asks about the Word in John 1", () => {
    const john = [{ verse: 1, words: study.wordsIn(JOHN, 1, 1) }];
    expect(ask("what is the Word in the Greek", john)).toMatchObject({ strong: "G3056" });
  });

  it("looks a word up by name when it isn't in the verse", () => {
    const bySaid = (w: string) => study.bySaid(w, "G");
    // As CLC Maryland's preacher said it, and as the transcriber wrote it.
    expect(findLexiconRequest("In Greek, Exousia.", bySaid)).toBe("G1849");
    expect(findLexiconRequest("Let's see Exusia in Greek", bySaid)).toBe("G1849");
    expect(findLexiconRequest("the Greek word agape", bySaid)).toBe("G26");
    // No Hebrew or Greek said: nothing.
    expect(findLexiconRequest("exousia", bySaid)).toBeNull();
    // English words that aren't a Hebrew or Greek name: nothing.
    expect(findLexiconRequest("what does faithful mean in the Greek", bySaid)).toBeNull();
    // Habitat, 2026-11-15: "taken" is a letter off the Hebrew ta·khan, and put it on screen.
    expect(findLexiconRequest("The anchor scripture for the third prayer for the wonderful service of this morning is taken from the Hebrews.", bySaid)).toBeNull();
    expect(findLexiconRequest("the Greek says a lot here, but taken together these verses mean power", bySaid)).toBeNull();
  });
});
