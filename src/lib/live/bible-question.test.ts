import { describe, expect, it } from "vitest";
import { backedBy, saysNothing } from "./answer-check";
import { askedIn, bibleQuestion, saysEnough } from "./bible-question";
import type { Translation } from "@/lib/scripture/bible";
import fs from "node:fs";
import path from "node:path";

const kjv = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data/bibles/kjv.json"), "utf8")) as Translation;

describe("a question the Bible answers", () => {
  it.each([
    ["Who was the mother of Samuel?", "Who was the mother of Samuel?"],
    ["Which king threw Daniel into the lions' den?", "Which king threw Daniel into the lions' den?"],
    ["So tell me, how many lepers came back to Jesus?", "how many lepers came back to Jesus?"],
    ["Hallelujah. Who did Paul send to Crete? Amen.", "Who did Paul send to Crete?"],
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
    // Vague, or pointing back at what was just said: not worth paying for (the owner, 2026-12-22).
    "Who said that to David?",
    "What did Joseph do?",
    "What did Adam give?",
    "What was the importance of those angels coming?",
    "Which Jesus is this?",
    "What is the Bible saying about that?",
    "Who is a Jesus girl?",
    // The preacher has answered it.
    "Who did Paul send to Crete? Titus.",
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
    ["Darius", { book: 26, chapter: 6, verseStart: 16 }, true],
    ["Nebuchadnezzar", { book: 26, chapter: 6, verseStart: 16 }, false],
    ["Zerubbabel", { book: 9, chapter: 12, verseStart: 7 }, false],
    ["Nathan", { book: 9, chapter: 12, verseStart: 99 }, false],
  ])("%s", (answer, ref, want) => expect(backedBy(answer, ref, [kjv])).toBe(want));
});

describe("a fact the preacher stops over", () => {
  it.each([
    ["I think King Eaz and somebody helped me fact check this.", ""],
    ["And I think he ruled for either sixteen or twelve years.", "King Ahaz was twenty years when he became king. Right?"],
    ["Let me fact check that too.", ""],
    ["And is it the butler or the baker?", "he made reference to Joseph."],
    ["And and what's the guy? That says silver or gold none I have.", "that is what will make a Peter."],
    ["I'm trying to find the name now but two kings were opposing him.", "there was a king called Ahaz. One was from Israel"],
    ["I've forgotten the, I don't know whether it's cow marks, but whoever did economics are you, you came out with first class", "But after science said that, another,"],
  ])("%s", (line, before) => expect(askedIn(line, before)?.unsure).toBe(true));

  it.each([
    ["Unto us a child is born, a son is what?", ""],
    ["In whose kindness?", "after you have suffered a while"],
    ["I always say it and you can fact check.", "sexual scandal concerning David"],
    ["I've forgotten the password.", "The Lord Jesus is good"],
    ["Is it Christ or the devil?", "who is within you"],
    ["So is it faith or foolishness?", "I believe in God."],
    ["What's the name of that latest car?", "The Bible says"],
    ["You are sure? Is it three or five?", "you were born in March"],
    ["Is it twenty seventeen or eighteen?", "That was the last time we saw Mary"],
    ["maybe one or two persons to just", "the holy spirit and the Bible"],
    ["Oh, what's his name?", "Because he's all around me. Is he your banner? Jesus"],
    ["What was the man celebrating?", "the goodness of God in the Bible"],
    ["I can't remember the lady that sang it.", "Jesus said he has overcome the world"],
  ])("not: %s", (line, before) => expect(askedIn(line, before)).toBeNull());
});

describe("numbers have to be there", () => {
  const ahaz = { book: 11, chapter: 16, verseStart: 2 };
  it("16 years, not 12", () => {
    expect(backedBy("16 years", ahaz, [kjv])).toBe(true);
    expect(backedBy("Sixteen years", ahaz, [kjv])).toBe(true);
    expect(backedBy("12 years", ahaz, [kjv])).toBe(false);
  });
});

describe("enough said for the AI", () => {
  it.each([
    ["What's the name? It's the color of the one.", false],
    ["And then to... What's her name? Shola listen.", false],
    ["what's the guy? That says silver or gold none I have.", true],
    ["the other man called... What's his name again? Yeah.", true],
    ["Let me fact check that too.", true],
  ])("%s", (heard, want) => expect(saysEnough(heard)).toBe(want));
});

it("no answer, said as if it were one", () => {
  for (const a of ["No one specific; multiple economists developed opposing theories", "No single person; technology disproved it", "Unknown"]) expect(saysNothing(a)).toBe(true);
  for (const a of ["Moravians", "Thomas Malthus", "Noah", "Nottingham"]) expect(saysNothing(a)).toBe(false);
});
