import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import type { Translation } from "./bible";
import { answerBlank, BlankFinder, blankIn } from "./blank";
import { formatRef } from "./parser";

// Lines as preachers said them, transcriber's mistakes and all.

const load = (id: string): Translation => ({ ...(JSON.parse(fs.readFileSync(path.join(process.cwd(), `data/bibles/${id}.json`), "utf8")) as Translation), id });
let finders: BlankFinder[];
beforeAll(async () => {
  finders = [await BlankFinder.build(load("bsb"), Infinity), await BlankFinder.build(load("kjv"), Infinity)];
});
const ask = (line: string, before = "", near: { book: number; chapter: number; verse?: number }[] = []) => {
  const a = answerBlank(finders, line, before, near);
  return a && `${a.answer} (${formatRef({ book: a.book, chapter: a.chapter, verseStart: a.verse })})`;
};

describe("a blank left for the church", () => {
  it.each([
    ["Bear you one another's burden, and so fulfill what?", "", /law of Christ \(Galatians 6:2\)/],
    ["we may have a quiet and peaceable life in all what?", "", /godliness.*\(1 Timothy 2:2\)/],
    ["No church communicated with me as concerning giving and what?", "", /receiving \(Philippians 4:15\)/],
    ["Without faith, it is impossible to what?", "The first thing is faith.", /please.*\(Hebrews 11:6\)/],
    ["In whom I am what?", "And a voice from heaven saying, this is my beloved son", /well.pleased/],
    ["that we may apply our hearts unto what?", "So teach us to number our days", /wisdom \(Psalm 90:12\)/],
    ["But Peter said, Ananias, why has Satan filled thy heart to lie to who?", "", /the Holy (Ghost|Spirit) \(Acts 5:3\)/],
  ])("%s", (line, before, want) => {
    expect(ask(line, before)).toMatch(want);
  });

  it("isn't a question that opens with one, or one to the people", () => {
    expect(blankIn("What did Paul do?")).toBeNull();
    expect(blankIn("Do you know what?")).toBeNull();
    expect(blankIn("He gave his only begotten son.")).toBeNull();
  });

  it.each(["Tell your neighbor what?", "I went to the market to buy what?", "He is going to do what?", "Jesus wants to be what?", "The secret of a good marriage is what?"])("gives no answer to %s", (line) => {
    expect(ask(line, "Good morning church, it is good to see you.")).toBeNull();
  });

  it("never answers with the words of the verse after the blank's own", () => {
    expect(ask("This guy said you must bear your cross. Bear what?", "They are there dragging and carrying the rods.", [{ book: 41, chapter: 14, verse: 27 }]) ?? "").not.toMatch(/^and/i);
  });
});
