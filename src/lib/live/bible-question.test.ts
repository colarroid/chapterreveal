import { describe, expect, it } from "vitest";
import { backedBy } from "./answer-check";
import { bibleQuestion } from "./bible-question";
import type { Translation } from "@/lib/scripture/bible";
import fs from "node:fs";
import path from "node:path";

const kjv = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data/bibles/kjv.json"), "utf8")) as Translation;

describe("a question the Bible answers", () => {
  it.each([
    ["Who said that to David?", "Who said that to David?"],
    ["So tell me, how many lepers came back to Jesus?", "how many lepers came back to Jesus?"],
    ["Hallelujah. What did Joseph do? Amen.", "What did Joseph do?"],
    ["Whose son was King Solomon?", "Whose son was King Solomon?"],
  ])("%s", (line, want) => {
    expect(bibleQuestion(line)).toBe(want);
  });

  it.each([
    "How many of you love Jesus?",
    "Who is ready to praise the Lord this morning?",
    "What does the Bible say?",
    "Who is like our God?",
    "What did God say?",
    "Who is Jesus to you?",
    "Where is minister David?",
    "He brought them to who?",
    "Jesus wept.",
  ])("not %s", (line) => {
    expect(bibleQuestion(line)).toBeNull();
  });
});

describe("an answer is backed by its passage", () => {
  it.each([
    ["Nathan the prophet", { book: 9, chapter: 12, verseStart: 7 }, true],
    ["He fled and left his garment", { book: 0, chapter: 39, verseStart: 12 }, true],
    ["One, a Samaritan", { book: 41, chapter: 17, verseStart: 16 }, true],
    ["Nathan the prophet", { book: 42, chapter: 3, verseStart: 16 }, false],
    ["Zerubbabel", { book: 9, chapter: 12, verseStart: 7 }, false],
    ["Nathan", { book: 9, chapter: 12, verseStart: 99 }, false],
  ])("%s", (answer, ref, want) => expect(backedBy(answer, ref, [kjv])).toBe(want));
});
