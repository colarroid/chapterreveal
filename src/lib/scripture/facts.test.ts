import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { versesFor, type Translation } from "./bible";
import { formatRef, parseSearch } from "./parser";
import { KJV_SHAPE } from "./kjv-shape";
import { FACTS, factFor } from "./facts";
import { numbersIn } from "./numbers-in";

const kjv = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data/bibles/kjv.json"), "utf8")) as Translation;
const plain = (t: string) => t.replace(/’/g, "'").replace(/\s+/g, " ").toLowerCase();

describe("facts", () => {
  it.each(FACTS.map((x) => [`${x.answer} (${x.ref})`, x] as const))("%s is where it says", (_, x) => {
    const ref = parseSearch(x.ref, KJV_SHAPE);
    expect(ref?.verseStart).toBeDefined();
    const text = versesFor(kjv, ref!).map((v) => v.text).join(" ");
    expect(plain(text)).toContain(plain(x.has));
  });

  it("a king's numbers are the verse's", () => {
    for (const x of FACTS.filter((y) => /^King at|^Reigned/.test(y.answer))) {
      const r = parseSearch(x.ref, KJV_SHAPE)!;
      const there = numbersIn(versesFor(kjv, r).map((v) => v.text).join(" "));
      for (const n of numbersIn(x.answer)) expect([...there], `${x.ref} ${x.answer}`).toContain(n);
    }
  });

  it.each([
    ["And I think he ruled for either sixteen or twelve years.", "I think King Eaz was twenty years when he became king. Right?", "King at 20, reigned 16 years", "2 Kings 16:2"],
    ["And is it the butler or the baker?", "in that same thing, he made reference to Joseph.", "The butler (cupbearer) forgot Joseph; the baker was hanged", "Genesis 40:23"],
    ["what's the guy? That says silver or gold none I have.", "that is what will make a Peter.", "Peter, to the lame man at the temple gate", "Acts 3:6"],
    ["how many years is one day to God?", "", "1,000 years", "2 Peter 3:8"],
    ["how many times should we forgive our brother?", "", "Seventy times seven", "Matthew 18:22"],
    ["How many children did he have?", "there was once a man named Job who lived in the land of Uz.", "7 sons and 3 daughters", "Job 1:2"],
    ["How old was Methuselah when he died?", "", "969 years", "Genesis 5:27"],
    ["How long did Hezekiah reign?", "Ahaz was his father.", "King at 25, reigned 29 years", "2 Chronicles 29:1"],
  ])("%s", (asked, before, answer, ref) => {
    const got = factFor(asked, before);
    expect(got && [got.answer, formatRef(got.ref)]).toEqual([answer, ref]);
  });

  it.each([
    ["Who said that to David?", "David once said, I was glad when they said to me, let us go into the house of the Lord."],
    ["You know, how many years God called Abraham?", "Did you understand how serious that is?"],
    ["How many of you love Jesus?", ""],
    ["How old are you?", "Abraham believed God."],
    ["How many years have you been in this church?", "Moses led them."],
    ["How long did I do that?", "Job lost everything. For years I fasted."],
    ["How long will you wait?", "Hezekiah was king."],
  ])("not a fact: %s", (asked, before) => expect(factFor(asked, before)).toBeNull());
});
