import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildSlides, shapeOf, stepVerse, type Translation } from "./bible";
import { detect, detectWithCarry, formatRef, parseSearch, unfinishedTail, type BibleShape, type ParseContext } from "./parser";
import { tokenize } from "./tokenize";

const kjv: Translation = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../data/bibles/kjv.json"), "utf8"));
const bible = shapeOf(kjv);

/** Formatted references found in text. */
const refs = (text: string, ctx?: ParseContext) => detect(text, bible, ctx).detections.map((d) => formatRef(d.ref));

describe("tokenize", () => {
  it("folds spoken numbers", () => {
    const nums = (s: string) => tokenize(s).filter((t) => t.num !== undefined).map((t) => t.num);
    expect(nums("three sixteen")).toEqual([3, 16]);
    expect(nums("twenty three")).toEqual([23]);
    expect(nums("twenty-one")).toEqual([21]);
    expect(nums("one hundred and nineteen")).toEqual([119]);
    expect(nums("one hundred and five and six")).toEqual([105, 6]);
    expect(nums("a hundred")).toEqual([100]);
  });
});

describe("explicit references", () => {
  it.each([
    ["Turn with me to John 3:16.", "John 3:16"],
    ["John chapter three verse sixteen", "John 3:16"],
    ["John three sixteen", "John 3:16"],
    ["John chapter 3 and verse 16", "John 3:16"],
    ["Romans 8:28", "Romans 8:28"],
    ["Romans eight twenty eight", "Romans 8:28"],
    ["Psalm twenty three", "Psalm 23"],
    ["Psalms 23 verse 1", "Psalm 23:1"],
    ["Psalm one hundred and nineteen verse one hundred and five", "Psalm 119:105"],
    ["Psalm one nineteen", "Psalm 119"],
    ["first Corinthians thirteen verse four", "1 Corinthians 13:4"],
    ["1st Corinthians 13:4", "1 Corinthians 13:4"],
    ["second Timothy one seven", "2 Timothy 1:7"],
    ["first John one nine", "1 John 1:9"],
    ["third John verse two", "3 John 1:2"],
    ["Song of Solomon chapter two verse four", "Song of Solomon 2:4"],
    ["Jude 24", "Jude 1:24"],
    ["Philemon verse six", "Philemon 1:6"],
    ["Acts of the Apostles 2:38", "Acts 2:38"],
    ["Revelations 21 4", "Revelation 21:4"],
    ["Saint John 14 6", "John 14:6"],
    ["the book of Isaiah chapter 40 verse 31", "Isaiah 40:31"],
    ["Mathew 6:33", "Matthew 6:33"],
    ["John 316", "John 3:16"],
  ])("%s", (text, want) => {
    expect(refs(text)).toEqual([want]);
  });

  it("reads ranges", () => {
    expect(refs("John 3 verses 16 to 18")).toEqual(["John 3:16-18"]);
    expect(refs("John 3:16-18")).toEqual(["John 3:16-18"]);
    expect(refs("Matthew 5 verse 3 to verse 12")).toEqual(["Matthew 5:3-12"]);
    expect(refs("Isaiah 53 verses 4 through 6")).toEqual(["Isaiah 53:4-6"]);
  });

  it("reads lists", () => {
    expect(refs("Proverbs 3, 5 and 6")).toEqual(["Proverbs 3:5-6"]);
    expect(refs("Romans 8 verses 1 and 28")).toEqual(["Romans 8:1", "Romans 8:28"]);
  });

  it("finds several references in one sentence", () => {
    expect(refs("Look at Romans 8:28 and also 2 Corinthians 5:17")).toEqual(["Romans 8:28", "2 Corinthians 5:17"]);
    expect(refs("Romans 8, 2 Corinthians 5")).toEqual(["Romans 8", "2 Corinthians 5"]);
  });

  it("ignores book names used as ordinary words", () => {
    expect(refs("Mark my words, this is the job of every believer")).toEqual([]);
    expect(refs("John said we should go")).toEqual([]);
    expect(refs("these acts of kindness")).toEqual([]);
  });

  it("drops chapters and verses that do not exist", () => {
    expect(refs("Jude 3 chapter")).toEqual(["Jude 1:3"]);
    expect(refs("Revelation 23")).toEqual([]);
    // Digits the transcriber glued together are split when only that reading exists.
    expect(refs("Psalm 151")).toEqual(["Psalm 15:1"]);
    expect(refs("Romans 99")).toEqual([]);
    // John 3 has 36 verses: keep the chapter, drop the impossible verse.
    expect(refs("John 3:40")).toEqual(["John 3"]);
  });

  it("scores clear citations above loose ones", () => {
    const c = (t: string) => detect(t, bible).detections[0].confidence;
    expect(c("John 3:16")).toBeGreaterThan(c("John 3 16"));
    expect(c("Romans 8 28")).toBeGreaterThan(c("John 3"));
    expect(c("Numbers 6 24")).toBeLessThan(c("John 3 16"));
    expect(c("Romans 8:28")).toBeGreaterThan(c("Romans 8"));
  });

  it("reports where the reference sits in the text", () => {
    const text = "Turn with me to Romans 8:28 please";
    const d = detect(text, bible).detections[0];
    expect(text.slice(d.start, d.end)).toBe("Romans 8:28");
  });
});

describe("said the way preachers say them (1 November services)", () => {
  it("skips thinking aloud between the book and its numbers", () => {
    expect(refs("In Genesis, I think twenty seven thirty eight, a time came")).toEqual(["Genesis 27:38"]);
    expect(refs("Romans, um, eight twenty eight")).toEqual(["Romans 8:28"]);
  });

  it("hears Numbers said in the singular, with a verse", () => {
    expect(refs("A time came at this number fourteen from verse two to four.")).toEqual(["Numbers 14:2-4"]);
    // Without a verse it's just a number.
    expect(refs("this is number fourteen on the list")).toEqual([]);
  });
});

describe("follow-ups", () => {
  const afterJohn3 = detect("John 3:16", bible).context;

  it("never gives a named book's impossible numbers to the book before it", () => {
    // 2 Peter has three chapters. Heard in a real service after Mark 13:4.
    const afterMark = detect("Mark chapter thirteen verse four", bible).context;
    expect(refs("second Peter chapter four verse three and KJV", afterMark)).toEqual([]);
    expect(refs("2 Peter 4:3", afterMark)).toEqual([]);
  });

  it("still follows on after a book is only mentioned in passing", () => {
    expect(refs("as John said, verse 17", afterJohn3)).toEqual(["John 3:17"]);
  });

  it("resolves verse-only follow-ups to the current chapter", () => {
    expect(refs("verse 17", afterJohn3)).toEqual(["John 3:17"]);
    expect(refs("go down to verse 20", afterJohn3)).toEqual(["John 3:20"]);
    expect(refs("the same chapter, verse 20", afterJohn3)).toEqual(["John 3:20"]);
    expect(refs("verses 17 to 19", afterJohn3)).toEqual(["John 3:17-19"]);
  });

  it("resolves chapter follow-ups to the current book", () => {
    expect(refs("chapter 4 verse 2", afterJohn3)).toEqual(["John 4:2"]);
  });

  it("follows within one piece of text", () => {
    expect(refs("Romans 12 verse 1. Now verse 2 says")).toEqual(["Romans 12:1", "Romans 12:2"]);
  });

  it("needs a reference first", () => {
    expect(refs("verse 17")).toEqual([]);
  });

  it("joins a book at the end of one segment to numbers at the start of the next", () => {
    const first = detect("Please turn with me to Romans", bible);
    expect(first.detections).toEqual([]);
    expect(first.context.pendingBook).toBe(43 + 1);
    expect(refs("chapter eight verse twenty eight", first.context)).toEqual(["Romans 8:28"]);
    expect(refs("8:28", first.context)).toEqual(["Romans 8:28"]);
  });
});

describe("manual search", () => {
  const s = (q: string) => {
    const r = parseSearch(q, bible);
    return r ? formatRef(r) : null;
  };
  it.each([
    ["Jn 3 16", "John 3:16"],
    ["jn3:16", "John 3:16"],
    ["1 cor 13:4-7", "1 Corinthians 13:4-7"],
    ["1cor 13 4", "1 Corinthians 13:4"],
    ["ps 23", "Psalm 23"],
    ["gen 1 1", "Genesis 1:1"],
    ["Prov 3:5, 6", "Proverbs 3:5-6"],
    ["rev 22 21", "Revelation 22:21"],
    ["ii kings 2 11", "2 Kings 2:11"],
    ["romans", "Romans 1"],
  ])("%s", (q, want) => {
    expect(s(q)).toBe(want);
  });
  it("returns null for nonsense", () => {
    expect(s("hello")).toBeNull();
  });
});

describe("slides and stepping", () => {
  it("keeps a short verse on one slide", () => {
    const slides = buildSlides(kjv, { book: 42, chapter: 3, verseStart: 16, verseEnd: 16 });
    expect(slides).toHaveLength(1);
    expect(slides[0].label).toBe("John 3:16");
  });

  it("splits a long verse into labelled parts", () => {
    // Esther 8:9 is the longest verse in the Bible.
    const slides = buildSlides(kjv, { book: 16, chapter: 8, verseStart: 9, verseEnd: 9 });
    expect(slides.length).toBeGreaterThan(1);
    expect(slides[0].label).toBe(`Esther 8:9 (1/${slides.length})`);
    expect(slides.map((s) => s.lines[0].text).join(" ")).toBe(kjv.books[16][7][8]);
  });

  it("groups a range into slides that each name their verses", () => {
    const slides = buildSlides(kjv, { book: 18, chapter: 23, verseStart: 1, verseEnd: 6 });
    expect(slides.length).toBeGreaterThan(1);
    expect(slides[0].label.startsWith("Psalm 23:1")).toBe(true);
    expect(slides.flatMap((s) => s.lines.map((l) => l.verse))).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("steps across chapter ends", () => {
    expect(stepVerse(kjv, 42, 3, 36, 1)).toEqual({ book: 42, chapter: 4, verseStart: 1, verseEnd: 1 });
    expect(stepVerse(kjv, 42, 4, 1, -1)).toEqual({ book: 42, chapter: 3, verseStart: 36, verseEnd: 36 });
    expect(stepVerse(kjv, 0, 1, 1, -1)).toBeNull();
  });
});

describe("references split across two stretches of speech", () => {
  // Reads stretches one after another, as the live console does.
  const stream = (...stretches: string[]) => {
    let ctx: ParseContext = {};
    let carry: string | null = null;
    return stretches.map((text) => {
      const res = detectWithCarry(text, bible, ctx, carry);
      ctx = res.context;
      carry = unfinishedTail(carry ? `${carry} ${text}` : text);
      return res.detections.map((d) => formatRef(d.ref));
    });
  };

  it("joins a number cut at a pause (from a real service)", () => {
    const [first, second] = stream("We'll be declaring the word of God ehm in Psalm ninety", "one our psalm of protection");
    expect(first).toEqual(["Psalm 90"]);
    expect(second).toEqual(["Psalm 91"]);
  });

  it("joins a chapter and verse cut after 'verse'", () => {
    expect(stream("turn with me to John chapter three verse", "sixteen for God so loved")[1]).toEqual(["John 3:16"]);
  });

  it("joins a verse said after the chapter, at a pause (from a real service)", () => {
    expect(stream("Isaiah forty two", "nine.")[1]).toEqual(["Isaiah 42:9"]);
  });

  it("joins a reference cut twice (from a demo)", () => {
    expect(stream("Turn with me to the book of second", "Peter chapter three verse", "seven.")[2]).toEqual(["2 Peter 3:7"]);
  });

  it("leaves a stretch that ended cleanly alone", () => {
    expect(unfinishedTail("Read Romans eight.")).toBeNull();
    expect(unfinishedTail("God is good all the time")).toBeNull();
    expect(stream("Romans eight twenty eight.", "one more thing")[1]).toEqual([]);
  });

  it("doesn't report the same reference again from the carried words", () => {
    expect(stream("open to Genesis one verse one and", "let's pray")[1]).toEqual([]);
  });
});

describe("references not in the Bible", () => {
  const missing = (text: string) => detect(text, bible).missing.map((m) => [formatRef({ book: m.book, chapter: m.chapter, verseStart: m.verse }), m.note]);

  it("says when the chapter doesn't exist", () => {
    expect(missing("Turn with me to the book of second Peter chapter four verse seven.")).toEqual([["2 Peter 4:7", "2 Peter has 3 chapters."]]);
    expect(missing("Jude chapter two")).toEqual([["Jude 2", "Jude has 1 chapter."]]);
    expect(refs("second Peter chapter four verse seven")).toEqual([]);
  });

  it("says when the verse doesn't exist", () => {
    expect(missing("John chapter three verse forty")).toEqual([["John 3:40", "John 3 has 36 verses."]]);
  });

  it("is quiet for real references", () => {
    expect(missing("second Peter chapter three verse seven")).toEqual([]);
    expect(missing("John 3:16 and Psalm 119")).toEqual([]);
  });

  it("follows the reference across pauses, as in the demo", () => {
    let ctx: ParseContext = {};
    let carry: string | null = null;
    const found: string[] = [];
    for (const text of ["Hello, congregation. Turn with me to the book of second", "Peter chapter four verse", "seven."]) {
      const res = detectWithCarry(text, bible, ctx, carry);
      found.push(...res.missing.map((m) => formatRef({ book: m.book, chapter: m.chapter, verseStart: m.verse })));
      ctx = res.context;
      carry = unfinishedTail(carry ? `${carry} ${text}` : text);
    }
    expect(found.at(-1)).toBe("2 Peter 4:7");
  });

  const across = (lines: string[]) => {
    let ctx: ParseContext = {};
    let carry: string | null = null;
    return lines.map((text) => {
      const res = detectWithCarry(text, bible, ctx, carry);
      ctx = res.context;
      carry = unfinishedTail(carry ? `${carry} ${text}` : text);
      return res.detections.map((d) => formatRef(d.ref));
    });
  };

  it("carries a book said at a line's end", () => {
    expect(across(["Turn with me to Psalm", "one twenty one verse one."]).at(-1)).toContain("Psalm 121:1");
    expect(across(["Turn with me to Psalm uh", "twenty three."]).at(-1)).toContain("Psalm 23");
  });

  it("keeps the chapter when the book is said again (Harvesting, 2026-12-02)", () => {
    const got = across(["Luke chapter seventeen. With Luke", "four.", "Okay, let's take it from verse fifteen."]);
    expect(got[1]).toEqual([]);
    expect(got[2]).toContain("Luke 17:15-37");
  });

  it("keeps the chapter through a repeated book and 'chapter number' (2026-11-25)", () => {
    const got = across(["Isaiah fifty eight.", "Verse six to eight. Isaiah", "chapter number fifty eight.", "Verse six, seven and eight."]);
    expect(got[3]).toContain("Isaiah 58:6-8");
  });
});

describe("a correction near the chapter", () => {
  const across = (lines: string[]) => {
    let ctx: ParseContext = {};
    let carry: string | null = null;
    return lines.map((text) => {
      const res = detectWithCarry(text, bible, ctx, carry);
      ctx = res.context;
      carry = unfinishedTail(carry ? `${carry} ${text}` : text);
      return res.detections.map((d) => formatRef(d.ref));
    });
  };
  it("reads 'sorry, seven' after Isaiah 8:2 as chapter 7 (Hope Nation, 2026-12-20)", () => {
    const got = across(["Give me Isaiah eight verse two.", "Let me see whether we can find that.", "Sorry, seven.", "Verse ten"]);
    expect(got[2]).toEqual(["Isaiah 7:2"]);
    expect(got[3]).toEqual(["Isaiah 7:10"]);
  });
  it("still reads a far number as the verse", () => {
    expect(across(["John three sixteen.", "Sorry, seventeen."])[1]).toEqual(["John 3:17"]);
    expect(across(["Revelation chapter three verse two?", "Oh, eighteen rather."])[1]).toEqual(["Revelation 3:18"]);
  });
});

describe("pauses", () => {
  it("doesn't read 'one minute' as a verse (City of Christ, 2026-11-19)", () => {
    const got = detect("Luke one, one minute, I think verse thirty four.", bible, {}).detections.map((d) => formatRef(d.ref));
    expect(got).not.toContain("Luke 1:1");
    expect(got).toContain("Luke 1:34");
  });
});

describe("Deuterocanonical books", () => {
  // The KJV's 66 books, then 14 Deuterocanonical ones of 60 verses a chapter (Sirach has 51 chapters).
  const withDeutero: BibleShape = {
    chapters: (b) => (b < 66 ? bible.chapters(b) : b === 70 ? 51 : b < 80 ? 16 : 0),
    verses: (b, c) => (b < 66 ? bible.verses(b, c) : 60),
  };
  const found = (text: string, shape: BibleShape) => detect(text, shape).detections.map((d) => formatRef(d.ref));

  it("are heard with a Bible that has them", () => {
    expect(found("turn to Sirach chapter three verse four", withDeutero)).toEqual(["Sirach 3:4"]);
    expect(found("Ecclesiasticus 2:1", withDeutero)).toEqual(["Sirach 2:1"]);
    expect(found("first Maccabees chapter two verse one", withDeutero)).toEqual(["1 Maccabees 2:1"]);
    expect(found("the book of Tobit chapter four verse fifteen", withDeutero)).toEqual(["Tobit 4:15"]);
    expect(found("Wisdom of Solomon chapter three verse one", withDeutero)).toEqual(["Wisdom of Solomon 3:1"]);
  });

  it("are just words with a 66-book Bible: nothing heard, no note", () => {
    for (const text of ["turn to Sirach chapter three verse four", "Judith chapter 3 verse 2", "wisdom chapter one verse five"]) {
      const res = detect(text, bible);
      expect(res.detections).toEqual([]);
      expect(res.missing).toEqual([]);
    }
  });

  it("leave the 66 books as they were", () => {
    expect(found("Esther 4:14", withDeutero)).toEqual(["Esther 4:14"]);
    expect(found("first Kings 3:5", withDeutero)).toEqual(["1 Kings 3:5"]);
    expect(found("Song of Songs 2:4", withDeutero)).toEqual(["Song of Solomon 2:4"]);
  });
});

describe("a preacher correcting themselves (Habitat, 2026-11-15)", () => {
  it("takes the book named with the correction, and its numbers", () => {
    const luke = detect("But in Luke fourteen one to Luke eighteen one to four,", bible).context;
    const r = detect("it Matthew, I beg your pardon, Matthew, is he eighteen one to four?", bible, luke);
    expect(r.detections.map((d) => formatRef(d.ref))).toEqual(["Matthew 18:1-4"]);
    expect(r.detections[0].confidence).toBeGreaterThanOrEqual(0.85);
  });

  it("gives a book said without its number the corrected one's", () => {
    const r = detect("I think is it in first Chronicles fifteen ten. I mean Corinthians and I beg your pardon. Fifteen ten.", bible);
    expect(r.detections.map((d) => formatRef(d.ref)).at(-1)).toBe("1 Corinthians 15:10");
    // As the transcriber heard it.
    const heard = detect("I think is it in first Chronicles fifteen ten. I'm Corinthians and I beg your pardon. Fifteen ten.", bible);
    expect(heard.detections.map((d) => formatRef(d.ref)).at(-1)).toBe("1 Corinthians 15:10");
  });

  it("leaves an ordinary 'sorry' alone", () => {
    expect(refs("I'm sorry, let's read John 3:16")).toEqual(["John 3:16"]);
    expect(refs("Romans, sorry, eight twenty eight")).toEqual(["Romans 8:28"]);
    expect(refs("sorry for the delay church, Matthew is a good book")).toEqual([]);
  });
});

describe("phrasings from the pulpit", () => {
  it("joins a book named a few words before its chapter", () => {
    expect(refs("in the book of Romans we read in chapter 12 verse 2")).toEqual(["Romans 12:2"]);
    expect(refs("Paul, writing to the Philippians, says in chapter 4 verse 13")).toEqual(["Philippians 4:13"]);
    // Clear enough for auto mode.
    expect(detect("in the book of Romans we read in chapter 12 verse 2", bible).detections[0].confidence).toBeGreaterThanOrEqual(0.85);
    // Across a pause, with words between.
    const first = detect("Please turn with me to Romans", bible);
    expect(refs("okay, so we are reading from chapter eight verse twenty eight", first.context)).toEqual(["Romans 8:28"]);
  });

  it("reads 'the first book of Samuel'", () => {
    expect(refs("the first book of Samuel chapter seventeen verse forty five")).toEqual(["1 Samuel 17:45"]);
    expect(refs("second book of Kings 2:11")).toEqual(["2 Kings 2:11"]);
  });

  it("takes 'verse 5 of chapter 3' to chapter 3", () => {
    const afterJohn1 = detect("John 1:1", bible).context;
    expect(refs("verse five of chapter three", afterJohn1)).toEqual(["John 3:5"]);
    expect(refs("verses 16 to 18 of chapter 3", afterJohn1)).toEqual(["John 3:16-18"]);
    expect(refs("verse 5 in chapter 3", afterJohn1)).toEqual(["John 3:5"]);
  });

  it("offers 'read twenty three' as a verse of the chapter in hand, on a card", () => {
    const inGenesis40 = detect("Genesis chapter forty verse fourteen", bible).context;
    const r = detect("Hallelujah. Can we read twenty three together? One, go.", bible, inGenesis40);
    expect(r.detections.map((d) => formatRef(d.ref))).toEqual(["Genesis 40:23"]);
    expect(r.detections[0].confidence).toBeLessThan(0.85);
    expect(refs("let's read from seventeen", inGenesis40)).toEqual(["Genesis 40:17"]);
    // A book's own numbers stay the book's.
    expect(refs("let's read 1 Corinthians 13", inGenesis40)).toEqual(["1 Corinthians 13"]);
    // No chapter in hand: just a number.
    expect(refs("can we read twenty three together")).toEqual([]);
    // Past the chapter's end: not a verse of it.
    expect(refs("read ninety nine together", inGenesis40)).toEqual([]);
  });

  it("reads chapters listed after the word 'chapter' as chapters", () => {
    // The Sermon on the Mount, not Matthew 5:6-7.
    expect(refs("Matthew chapter five, six and seven")).toEqual(["Matthew 5"]);
    expect(refs("Proverbs 3, 5 and 6")).toEqual(["Proverbs 3:5-6"]);
    expect(refs("John chapter three verse sixteen")).toEqual(["John 3:16"]);
  });

  it("doesn't call Psalm 121 'not in the Bible' when it was heard as 'one twenty one'", () => {
    const res = detect("Psalm one twenty one", bible);
    expect(res.detections.map((d) => formatRef(d.ref))).toEqual(["Psalm 121"]);
    expect(res.missing).toEqual([]);
    expect(detect("Psalm one twenty one verse one", bible).missing).toEqual([]);
  });
});

// Habitat, 8 November 2026: readings that didn't say where they end, or said it roughly.
describe("open-ended readings", () => {
  it.each([
    ["maybe help us project that that should be Luke six from verse twenty seven to", "Luke 6:27-49"],
    ["Luke six from verse twenty seven to. It's a long read.", "Luke 6:27-49"],
    ["Luke 6 from verse 27.", "Luke 6:27-49"],
    ["Luke six from verse twenty seven downwards", "Luke 6:27-49"],
    ["Luke 6 verse 27 to the end", "Luke 6:27-49"],
    ["Exodus one verse fifteen or so to twenty one", "Exodus 1:15-21"],
    ["Luke six from verse twenty seven to thirty three", "Luke 6:27-33"],
  ])("%s", (text, ref) => {
    expect(refs(text)).toEqual([ref]);
  });

  it("follows a chapter named just before", () => {
    expect(refs("In Exodus one, I think from verse fifteen or so to twenty one.")).toContain("Exodus 1:15-21");
  });

  it("leaves a verse that is only being quoted from", () => {
    expect(refs("Luke 6 from verse 27 it says love your enemies")).toEqual(["Luke 6:27"]);
    expect(refs("John 3:16 to")).toEqual(["John 3:16"]);
  });
});

describe("chapters said the way preachers say them (8 November services)", () => {
  it("reads 'thirty eight' as chapter thirty verse eight where the book has no chapter 38", () => {
    expect(refs("Open your Bibles to Proverbs thirty eight to nine")).toEqual(["Proverbs 30:8-9"]);
    expect(refs("Genesis fifty one")).toEqual(["Genesis 50:1"]);
  });

  it("leaves real chapters, and a verse named after, alone", () => {
    expect(refs("Isaiah forty three")).toEqual(["Isaiah 43"]);
    expect(refs("Psalm thirty eight")).toEqual(["Psalm 38"]);
    expect(refs("John twenty two verse five")).toEqual([]);
  });

  it("hears a chapter said again digit by digit as the same chapter", () => {
    expect(refs("Psalm sixty seven, Psalm six seven. Verse six to seven, it says")).toEqual(["Psalm 67", "Psalm 67", "Psalm 67:6-7"]);
    expect(refs("Psalm one hundred and nineteen. Psalm one nineteen verse five")).toContain("Psalm 119:5");
  });

  it("still hears a different chapter and verse of the same book", () => {
    expect(refs("Psalm sixty seven. Psalm six eight")).toEqual(["Psalm 67", "Psalm 6:8"]);
  });
});


describe("a preacher correcting the reference (every service to 2026-11-15, replayed)", () => {
  const ctxOf = (text: string) => detect(text, bible).context;
  const said = (text: string, ctx = {}) => detect(text, bible, ctx).detections.map((d) => `${formatRef(d.ref)}${d.correction ? " (correction)" : ""}`);

  it("marks a reference said after 'sorry', 'I beg your pardon', 'no,'", () => {
    expect(said("Okay. Sorry. Hebrews eleven thirteen. We'll come back")).toEqual(["Hebrews 11:13 (correction)"]);
    expect(said("it Matthew, I beg your pardon, Matthew, is he eighteen one to four?", ctxOf("But in Luke fourteen one to Luke eighteen one to four,"))).toEqual([
      "Matthew 18:1-4 (correction)",
    ]);
    expect(said("No, John three seventeen.")).toEqual(["John 3:17 (correction)"]);
    // Not a correction.
    expect(said("No man cometh unto the Father but by me. John fourteen six.")).toEqual(["John 14:6"]);
  });

  it("hears a number said to correct the verse: 'Oh, eighteen rather' (CLC Maryland)", () => {
    const rev = ctxOf("In Revelations chapter three verse two?");
    expect(said("Oh, eighteen rather.", rev)).toEqual(["Revelation 3:18 (correction)"]);
    expect(said("Sorry, eighteen.", rev)).toEqual(["Revelation 3:18 (correction)"]);
    expect(said("Sorry, four two.", rev)).toEqual(["Revelation 4:2 (correction)"]);
    // Everyday words, not corrections.
    expect(said("Sorry, one more thing before we go.", rev)).toEqual([]);
    expect(said("No, three people came to him.", rev)).toEqual([]);
    expect(said("He says no one.", rev)).toEqual([]);
    expect(said("I'd take one rather than the other.", rev)).toEqual([]);
  });

  it("corrects only a reference just given, not years said long after (Sons of God is Zion)", () => {
    // John 13 put up thirteen minutes earlier: "twenty sixteen… twenty twenty six rather" were years.
    const john = { ...ctxOf("John chapter thirteen verse thirty four."), fresh: false };
    expect(said("He's twenty sixteen. Twenty twenty six rather.", john)).toEqual([]);
    expect(said("Sorry, eighteen.", john)).toEqual([]);
    // Said just after the reference, it still corrects it.
    const rev = { ...ctxOf("In Revelations chapter three verse two?"), fresh: true };
    expect(said("Oh, eighteen rather.", rev)).toEqual(["Revelation 3:18 (correction)"]);
    // A reference in the same words can be corrected, however old the last one.
    expect(said("Revelation three verse two, oh, eighteen rather.", { ...rev, fresh: false })).toEqual(["Revelation 3:2", "Revelation 3:18 (correction)"]);
  });

  it("reads past a preacher checking the verse: 'verse I think, is it five, five twenty?' (Habitat)", () => {
    const eph = ctxOf("In Ephesians chapter five,");
    expect(said("and verse I think, is it five five twenty? The bible says, giving", eph)).toEqual(["Ephesians 5:20"]);
    expect(said("verse five twenty", eph)).toEqual(["Ephesians 5:5"]);
  });

  it("hears 'verse' misheard as 'base' after a chapter (Grace Assembly)", () => {
    expect(said("Give me Exodus chapter two base five.")).toEqual(["Exodus 2:5"]);
    expect(said("the base of the mountain in Exodus chapter nineteen")).toEqual(["Exodus 19"]);
  });
});

// New Heritage, 2026-11-18: "we are reading two fourteen not two fifteen"
// read as Philippians 2:2, and 2:15 stayed up for two and a half minutes.
describe("a verse put right with 'not'", () => {
  const philippians2 = { book: 49, chapter: 2 };
  it("takes the numbers that aren't after 'not', as a correction", () => {
    for (const t of ["and crooked we are reading two fourteen not two fifteen", "it's two fourteen, not two fifteen", "not two fifteen, two fourteen", "we are reading verse fourteen not fifteen", "Philippians two fourteen not two fifteen"]) {
      expect(refs(t, philippians2), t).toEqual(["Philippians 2:14"]);
    }
    expect(detect("we are reading two fourteen not two fifteen", bible, philippians2).detections[0].correction).toBe(true);
  });
});

// Hope Nation: "I'm going to read four scriptures for you" was Psalm 91:4.
describe("a number after 'read' that counts things", () => {
  const psalm91 = { book: 18, chapter: 91 };
  it("isn't a verse", () => {
    expect(refs("I'm going to read four scriptures for you.", psalm91)).toEqual([]);
    expect(refs("let's read it two times", psalm91)).toEqual([]);
  });
  it("still is when it's a verse", () => {
    expect(refs("Can we read four together?", psalm91)).toEqual(["Psalm 91:4"]);
  });
});


describe("a tens digit glued to a units word", () => {
  // The transcriber, mid-sentence, wrote "Psalm sixty seven" as "Psalm 6seven" and Psalm 6 went to the preview (Harvesting Faith, 2026-11-22).
  it("is the number it was said as", () => {
    expect(refs("Psalm 6seven. Verses six and seven")).toEqual(["Psalm 67:6-7"]);
    expect(tokenize("nine: 4five am").filter((t) => t.num !== undefined).map((t) => t.num)).toEqual([9, 45]);
  });
});

describe("a number said digit by digit", () => {
  // "Psalms one one nine… verse one hundred three to one zero five… one one nine verse one zero three" (Hope Nation, 2026-11-22).
  it("is read as the hundred it was", () => {
    expect(refs("Let's read Psalms one one nine.")).toEqual(["Psalm 119"]);
    expect(refs("Psalm one one nine verse one hundred three to one zero five.")).toEqual(["Psalm 119:103-105"]);
    expect(refs("Psalm one oh one")).toEqual(["Psalm 101"]);
    expect(refs("Psalm one o six verse one")).toEqual(["Psalm 106:1"]);
  });
  it("leaves two digits and ordinary numbers as they were", () => {
    expect(refs("Genesis one one")).toEqual(["Genesis 1:1"]);
    expect(refs("John three sixteen")).toEqual(["John 3:16"]);
    expect(refs("Romans eight twenty eight")).toEqual(["Romans 8:28"]);
  });
});

describe("a correction that gives a chapter and its verse", () => {
  // "Sorry, one one nine verse one zero three" also read as verse 119, a stray card (Hope Nation, 2026-11-22).
  it("is the chapter and verse, with no stray verse beside it", () => {
    expect(refs("Sorry, three verse sixteen", { book: 42, chapter: 3 })).toEqual(["John 3:16"]);
    expect(refs("Sorry, one one nine verse one zero three", { book: 18, chapter: 119 })).toEqual(["Psalm 119:103"]);
    expect(refs("Sorry, eighteen", { book: 65, chapter: 3 })).toEqual(["Revelation 3:18"]);
  });
});

describe("a chapter and verse said as ordinals", () => {
  // "John, the third chapter, the twenty seventh verse" was heard as nothing (Sons of God is Zion, 2026-11-22).
  it("is that chapter and verse", () => {
    expect(refs("Praise the Lord. John, the third chapter, the twenty seventh verse. Amen.")).toEqual(["John 3:27"]);
    expect(refs("Romans, the eighth chapter, verse twenty eight")).toEqual(["Romans 8:28"]);
    expect(refs("Romans 8, the 28th verse")).toEqual(["Romans 8:28"]);
  });
  it("leaves ordinals that aren't a chapter or verse alone", () => {
    expect(refs("First Kings nineteen verse four")).toEqual(["1 Kings 19:4"]);
    expect(refs("on the third day he rose")).toEqual([]);
  });
});

describe("a book's name said again before its chapter", () => {
  // "Amen. Second Chronicles. Chronicles." then "Chapter twenty verse twenty two." (Harvesting Faith, 2026-11-22).
  it("keeps the book, numbered as first said", () => {
    const first = detectWithCarry("Amen. Second Chronicles. Chronicles.", bible, { book: 9, chapter: 20 }, null);
    const next = detectWithCarry("Chapter twenty verse twenty two.", bible, first.context, unfinishedTail("Amen. Second Chronicles. Chronicles."));
    expect(next.detections.map((d) => formatRef(d.ref))).toEqual(["2 Chronicles 20:22"]);
  });
});

describe("\"first\" before a chapter that has its own number", () => {
  // "In Exodus, I think first chapter twenty seven and then chapter thirty also" (Hope Nation, 2026-11-22).
  it("is \"first of all\", not chapter one", () => {
    expect(refs("In Exodus, I think first chapter twenty seven and then")).toEqual(["Exodus 27"]);
  });
});

describe("a book named on its own line, its chapter said after", () => {
  // "First Thessalonians," / "verse sixteen to eighteen." / … / "Five verse sixteen to eighteen" (a midweek service):
  // read as John 3:16-18 (the chapter before), then as nothing.
  it("is the book in hand: no verse from the chapter before, and its chapter when said", () => {
    let ctx = detectWithCarry("First Thessalonians,", bible, { book: 42, chapter: 3 }, null).context;
    const next = detectWithCarry("verse sixteen to eighteen.", bible, ctx, null);
    expect(next.detections).toEqual([]);
    ctx = next.context;
    expect(detectWithCarry("Five verse sixteen to eighteen, yeah.", bible, ctx, null).detections.map((d) => formatRef(d.ref))).toEqual(["1 Thessalonians 5:16-18"]);
  });
});

describe("a number said with 'hundred'", () => {
  it("is one number, never digits run together: not Psalm 19:4 (RCCG LP70, 2026-12-06)", () => {
    const first = detectWithCarry("to give glory on your Psalm one hundred", bible, {}, null);
    expect(detectWithCarry("and ninety four. It says, enter into his", bible, first.context, "to give glory on your Psalm one hundred").detections.map((d) => formatRef(d.ref))).toEqual([]);
    expect(detect("Psalm one hundred and nineteen verse 105", bible).detections.map((d) => formatRef(d.ref))).toEqual(["Psalm 119:105"]);
    // Digits run together are still read as chapter and verse.
    expect(detect("Psalm 194", bible).detections.map((d) => formatRef(d.ref))).toEqual(["Psalm 19:4"]);
  });
});

// The preacher putting the reference right, as said in services to 2026-12-11.
describe("corrections the preacher makes", () => {
  const fixed = (t: string, ctx?: ParseContext) => detect(t, bible, ctx).detections.filter((d) => d.correction).map((d) => formatRef(d.ref));
  it("the reference after 'sorry', 'I mean', 'I beg your pardon', 'no', 'correction', 'make that' is the one meant", () => {
    expect(fixed("John three sixteen, sorry, John three seventeen")).toEqual(["John 3:17"]);
    expect(fixed("Romans eight twenty eight. Sorry, I mean Romans eight thirty eight.")).toEqual(["Romans 8:38"]);
    expect(fixed("Genesis twelve, no, Genesis thirteen")).toEqual(["Genesis 13"]);
    expect(fixed("verse five, correction, verse six", { book: 42, chapter: 3 })).toEqual(["John 3:6"]);
    expect(fixed("Ephesians two eight. Make that verse nine.", { book: 48, chapter: 2 })).toEqual(["Ephesians 2:9"]);
    // The Habitat Church, 2026-11-15: 1 Chronicles 15:10 stayed up.
    expect(fixed("I'm Corinthians and I beg your pardon. Fifteen ten.", { book: 12, chapter: 15 })).toEqual(["1 Corinthians 15:10"]);
    // The Hope Nation Church, 2026-11-22.
    expect(fixed("Sorry, one one nine verse one zero three", { book: 18, chapter: 119 })).toEqual(["Psalm 119:103"]);
  });
  it("'to, I mean, twelve' ends the range; it doesn't correct its start (The Habitat Church, 2026-11-11)", () => {
    expect(refs("start from verse nine to, I mean, twelve?", { book: 50, chapter: 1 })).toEqual(["Colossians 1:9-12"]);
  });
});

describe("a reference broken by a pause (2026-12-23 and 25)", () => {
  const said = (...lines: string[]) => {
    let ctx: ParseContext = {};
    let carry: string | null = null;
    return lines.map((l) => {
      const r = detectWithCarry(l, bible, ctx, carry);
      ctx = r.context;
      carry = unfinishedTail(carry ? `${carry} ${l}` : l);
      return r.detections.map((d) => formatRef(d.ref)).join(", ");
    });
  };
  it("the rest of the verse's number comes in the next line (Habitat)", () => {
    expect(said("he has not abandoned us. Lamentations three verse twenty.", "Two says that the steadfast love of God")).toEqual(["Lamentations 3:20", "Lamentations 3:22"]);
    expect(said("Lamentations three verse twenty.", "Two things I want you to see")[1]).toBe("");
    expect(said("Lamentations three verse eleven.", "Two says that")[1]).toBe("");
  });
  it("'through' waits for its end, and never reads to the chapter's end (New Heritage)", () => {
    expect(said("If you look at Luke chapter one,", "from verse thirty one through", "thirty five,")).toEqual(["Luke 1", "Luke 1:31", "Luke 1:31-35"]);
  });
});

// The crossover services, 2026-12-31.
describe("numbers in a row, and a point's number", () => {
  it("three in a row are chapters", () => {
    expect(refs("I will tell you the story. Genesis one two three.")).toEqual(["Genesis 1"]);
    expect(refs("go home and read Genesis one, two, three.")).toEqual(["Genesis 1"]);
    expect(refs("Psalm one two three")).toEqual(["Psalm 123"]);
    expect(refs("Genesis one verse two, three")[0]).toBe("Genesis 1:2-3");
  });
  it("'Verse ten. Number ten.' is his tenth point", () => {
    expect(refs("Verse ten. Number ten.", { book: 63, chapter: 1 })).toEqual([]);
    expect(refs("Verse ten.", { book: 44, chapter: 1 })).toEqual(["Romans 1:10"]);
  });
});
