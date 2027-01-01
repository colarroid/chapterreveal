import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { Translation } from "@/lib/scripture/bible";
import { intentShows, scriptureIntent } from "./scripture-intent";

const kjv: Translation = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../data/bibles/kjv.json"), "utf8"));
const verse = (b: number, c: number, v: number) => [kjv.books[b][c - 1][v - 1]];
/** The intent of `ref` as said in `line`. */
const of = (line: string, ref: string, verses: string[], before = "") => {
  const start = line.indexOf(ref);
  return scriptureIntent({ before, line, start, end: start + ref.length, verses });
};

describe("what the preacher means by a passage they name", () => {
  it("the four from the brief: up, card, up, card", () => {
    expect(of("Turn with me to John 3:16.", "John 3:16", verse(42, 3, 16))).toBe("turn");
    expect(of("I remember reading something similar in Romans 8:28.", "Romans 8:28", verse(44, 8, 28))).toBe("compare");
    expect(of("As we saw earlier in Genesis 12:3, God blessed Abraham.", "Genesis 12:3", verse(0, 12, 3))).toBe("back");
    const proverbs = of("The Bible says in Proverbs 3:5 that we should trust in the Lord.", "Proverbs 3:5", verse(19, 3, 5));
    expect(proverbs).toBe("discuss");
    expect(intentShows(proverbs)).toBe(false);
  });

  it("'says that' with the verse's own words is a reading (2 Corinthians 10:5, Pre-Shiloh)", () => {
    const line = "In 2 Corinthians 10:5, the Bible says that casting down imaginations and every high thing that exalted itself against the knowledge of God and bringing into captivity every thought to the obedience of Christ.";
    expect(of(line, "2 Corinthians 10:5", verse(46, 10, 5))).toBe("read");
  });

  it("what it says, in the preacher's words, is talked about (Isaiah 40:31)", () => {
    expect(of("THAT IS WHY THE BIBLE SAYS IN THE BOOK OF ISAIAH 40:31 THAT WE NEED HIS STRENGTH.", "ISAIAH 40:31", verse(22, 40, 31))).toBe("discuss");
  });

  it("a verse announced as the next one to read waits: it isn't read yet (New Heritage, 2026-12-09)", () => {
    expect(of("and then we will read verse 70.", "verse 70", verse(41, 1, 70))).toBe("discuss");
    expect(of("After that we'll read Romans 8:28.", "Romans 8:28", verse(44, 8, 28))).toBe("discuss");
    // Reading it now is still read now.
    expect(of("Now we will read Romans 8:28.", "Romans 8:28", verse(44, 8, 28))).toBe("turn");
    expect(of("Let's read Romans 8:28 together.", "Romans 8:28", verse(44, 8, 28))).toBe("turn");
  });

  it("not going to read it now", () => {
    expect(of("I'm not about to ask you what does John 3:16 say.", "John 3:16", verse(42, 3, 16))).toBe("discuss");
    expect(of("I'm going to omit reading Ephesians 3:16 because they pretty much say the same thing.", "Ephesians 3:16", verse(48, 3, 16))).toBe("discuss");
    expect(of("In 1 Kings chapter 13, you can read it from 1 Kings 13:1-25.", "1 Kings 13:1-25", verse(10, 13, 1))).toBe("discuss");
  });

  it("an invitation that starts with 'if' is still one ('If you go to Isaiah 30…, let's put the Living Bible')", () => {
    expect(intentShows(of("If you go to Isaiah 30:1-7, let's put the Living Bible translation because of time.", "Isaiah 30:1-7", verse(22, 30, 1)))).toBe(true);
  });

  it("named after it was quoted, it was read ('…is death. Romans 8:6')", () => {
    expect(of("Romans 8:6.", "Romans 8:6", verse(44, 8, 6), "For to be carnally minded is death; but to be spiritually minded is life and peace.")).toBe("read");
  });

  it("said on its own, it can't be told yet: up, as before", () => {
    expect(of("Deuteronomy 8:18.", "Deuteronomy 8:18", verse(4, 8, 18))).toBe("unclear");
    expect(intentShows("unclear")).toBe(true);
  });

});

describe("from real services (auto_decisions, Oct–Nov 2026)", () => {
  it("'you can read verse two' asks someone to read it now: up", () => {
    expect(intentShows(of("Center on heaven. Verse two, you can read verse", "Verse two", verse(50, 3, 2)))).toBe(true);
  });
  it("'where we read Romans 5:20' points back to it: up (the operator kept it)", () => {
    expect(of("And you can understand it well because you see where we read Romans 5:20.", "Romans 5:20", verse(44, 5, 20))).toBe("back");
  });

  it("talked about, not read (2026-12 services): a card", () => {
    const card = (line: string, ref: string, v: string[]) => expect(intentShows(of(line, ref, v))).toBe(false);
    card("Isaiah 40 verse 28 was talking about the one who made all things.", "Isaiah 40 verse 28", verse(22, 40, 28));
    card("Because what Joshua 1:8 is saying is this, you will only be successful on this premise that you are able to observe this law and do all of it.", "Joshua 1:8", verse(5, 1, 8));
    card("And we explained that from 2 Corinthians 4:3 and 4 from Romans 1:18 to 21 from John 1:10.", "2 Corinthians 4:3", verse(46, 4, 3));
    card("Luke 22:32, Acts 4:31.", "Luke 22:32", verse(41, 22, 32));
    card("If you read James 3:2 and you read down to verse 10, you see the tongue.", "James 3:2", verse(58, 3, 2));
  });

  it("still read: 'I declare', 'Remember… John writing said', 'I want to quote it to you'", () => {
    expect(intentShows(of("I declare 2 Corinthians 6:2, behold, now is the accepted time; behold, now is the day of salvation.", "2 Corinthians 6:2", verse(46, 6, 2)))).toBe(true);
    expect(of("Remember also in John 1, John 1:10, John writing said, He was in the world, and this is just to further emphasize what Paul said in Romans 1.", "John 1:10", verse(42, 1, 10))).toBe("back");
    expect(intentShows(of("I want to quote it to you, Matthew 13:14, by hearing ye shall hear, and shall not understand.", "Matthew 13:14", verse(39, 13, 14)))).toBe(true);
  });
});

describe("words that only look like a comparison (New Heritage, 2026-12-31)", () => {
  it("'take you to another scripture' goes there", () => {
    expect(intentShows(of("Let me take you to another scripture. Philippians 3:13.", "Philippians 3:13", verse(49, 3, 13)))).toBe(true);
    expect(of("There is another scripture, Philippians 3:13, that is similar.", "Philippians 3:13", verse(49, 3, 13))).toBe("compare");
  });
  it("'also found' in a verse read out isn't one", () => {
    expect(of("And thou hast also found grace in my sight. Verse 13,", "Verse 13", verse(1, 33, 13))).not.toBe("compare");
    expect(of("It is also found in Romans 8:28.", "Romans 8:28", verse(44, 8, 28))).toBe("compare");
  });
});
