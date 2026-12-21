import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { shapeOf, type Translation } from "./bible";
import { detect, formatRef, type ParseContext } from "./parser";

// Ways a reference can be said, written down before any service has to teach them (said-ways.ts).

const bible = shapeOf(JSON.parse(fs.readFileSync(path.join(process.cwd(), "data/bibles/kjv.json"), "utf8")) as Translation);
const J3: ParseContext = { book: 42, chapter: 3, verse: 16 };
const SAID: [say: string, want: string, hand?: ParseContext][] = [
 // book last, ordinals
 ["the eighth chapter of Romans verse twenty eight", "Romans 8:28"], ["Romans chapter eight and the twenty eighth verse", "Romans 8:28"],
 ["verse twenty eight of Romans eight", "Romans 8:28"], ["verse twenty eight of Romans chapter eight", "Romans 8:28"],
 ["verse sixteen of the third chapter of John", "John 3:16"], ["the third chapter of the gospel of John verse sixteen", "John 3:16"],
 ["the third chapter of John, the sixteenth verse", "John 3:16"], ["chapter three of the book of John verse sixteen", "John 3:16"],
 ["chapter three verse sixteen of the gospel of John", "John 3:16"], ["chapter three verse sixteen of John", "John 3:16"],
 ["the book of John, the third chapter, verse sixteen", "John 3:16"], ["John's gospel chapter three verse sixteen", "John 3:16"],
 ["the gospel according to John chapter three verse sixteen", "John 3:16"], ["the gospel according to Saint John chapter three verse sixteen", "John 3:16"],
 ["Saint Matthew chapter five verse three", "Matthew 5:3"], ["Saint Luke's gospel, chapter ten verse nineteen", "Luke 10:19"],
 ["the twenty third Psalm", "Psalm 23"], ["the first Psalm", "Psalm 1"], ["the ninety first Psalm verse one", "Psalm 91:1"], ["Psalm number ninety one verse one", "Psalm 91:1"],
 ["Psalms ninety one verse one", "Psalm 91:1"], ["the book of Psalms chapter ninety one verse one", "Psalm 91:1"], ["Psalm of David twenty three verse four", "Psalm 23:4"],
 ["the hundred and twenty first Psalm", "Psalm 121"], ["Psalm a hundred and twenty one verse one", "Psalm 121:1"], ["Psalm one hundred and nineteen verse one hundred and five", "Psalm 119:105"],
 ["Psalm one one nine verse one zero five", "Psalm 119:105"], ["Psalm one nineteen one oh five", "Psalm 119:105"],
 // letters
 ["Paul's letter to the Romans chapter twelve verse one", "Romans 12:1"], ["Paul's first letter to the Corinthians chapter thirteen verse four", "1 Corinthians 13:4"],
 ["the first letter of Paul to the Corinthians chapter thirteen verse four", "1 Corinthians 13:4"], ["the second letter to Timothy chapter one verse seven", "2 Timothy 1:7"],
 ["the epistle of James chapter one verse five", "James 1:5"], ["the epistle to the Hebrews chapter eleven verse one", "Hebrews 11:1"], ["the letter to the Ephesians chapter six verse ten", "Ephesians 6:10"],
 ["first epistle of Peter chapter five verse seven", "1 Peter 5:7"], ["one Corinthians thirteen four", "1 Corinthians 13:4"], ["Corinthians one chapter thirteen verse four", "1 Corinthians 13:4"],
 ["the first book of Samuel chapter seventeen verse forty five", "1 Samuel 17:45"], ["the second book of Kings chapter five verse ten", "2 Kings 5:10"], ["Kings two chapter five verse ten", "2 Kings 5:10"],
 ["the book of first Kings chapter eighteen verse forty four", "1 Kings 18:44"], ["third John verse two", "3 John 1:2"], ["Third John two", "3 John 1:2"], ["the third epistle of John verse two", "3 John 1:2"],
 // names
 ["Revelations chapter three verse twenty", "Revelation 3:20"], ["the book of Revelations twelve eleven", "Revelation 12:11"], ["the revelation of John chapter twelve verse eleven", "Revelation 12:11"],
 ["the Acts of the Apostles chapter two verse one", "Acts 2:1"], ["Act chapter two verse one", "Acts 2:1"], ["Songs of Solomon two verse four", "Song of Solomon 2:4"], ["the Song of Songs chapter two verse four", "Song of Solomon 2:4"],
 ["Proverb chapter three verse five", "Proverbs 3:5"], ["the book of Proverbs three five and six", "Proverbs 3:5-6"], ["Phillipians four thirteen", "Philippians 4:13"], ["Colossian three two", "Colossians 3:2"], ["Galatian chapter five verse twenty two", "Galatians 5:22"],
 ["Ephesian six ten", "Ephesians 6:10"], ["Hebrew eleven one", "Hebrews 11:1"], ["Hebrew chapter eleven verse one", "Hebrews 11:1"], ["Roman chapter eight verse one", "Romans 8:1"], ["Deuteronomy twenty eight thirteen", "Deuteronomy 28:13"], ["Lamentation three twenty two", "Lamentations 3:22"],
 ["Ecclesiastics chapter three verse one", "Ecclesiastes 3:1"], ["Jude verse twenty four", "Jude 1:24"], ["Philemon verse six", "Philemon 1:6"], ["Obadiah verse seventeen", "Obadiah 1:17"], ["Habakuk two two", "Habakkuk 2:2"],
 // ranges
 ["Matthew five verses three through twelve", "Matthew 5:3-12"], ["Matthew five from three to twelve", "Matthew 5:3-12"], ["Matthew chapter five starting from verse three to verse twelve", "Matthew 5:3-12"], ["Matthew five beginning at verse three", "Matthew 5:3"],
 ["Matthew chapter five reading from verse three", "Matthew 5:3"], ["Matthew five verse three down to twelve", "Matthew 5:3-12"], ["Matthew five between verse three and verse twelve", "Matthew 5:3-12"], ["the first three verses of Psalm twenty three", "Psalm 23:1-3"],
 ["Psalm twenty three the first three verses", "Psalm 23:1-3"], ["the last verse of Matthew chapter twenty eight", "Matthew 28:20"], ["Matthew twenty eight the last verse", "Matthew 28:20"], ["the last two verses of Matthew twenty eight", "Matthew 28:19-20"],
 ["Matthew twenty eight verse nineteen and twenty", "Matthew 28:19-20"], ["Matthew twenty eight verses nineteen and twenty", "Matthew 28:19-20"], ["Genesis one verse one, two and three", "Genesis 1:1-3"], ["the whole of Psalm one hundred", "Psalm 100"], ["John one verse one to the end", "John 1:1-51"],
 ["Isaiah fifty three verses four, five", "Isaiah 53:4-5"], ["Romans eight, one to four", "Romans 8:1-4"], ["Romans eight, verse one through to four", "Romans 8:1-4"], ["Romans eight verse one up to verse four", "Romans 8:1-4"], ["Romans eight verses one until four", "Romans 8:1-4"],
 // parts of a verse, fillers
 ["Romans eight verse twenty eight b", "Romans 8:28"], ["Romans eight twenty eight, the b part", "Romans 8:28"], ["the b part of Romans eight verse twenty eight", "Romans 8:28"], ["John chapter, uh, three verse, uh, sixteen", "John 3:16"], ["John, chapter three, and I'm reading from verse sixteen", "John 3:16"],
 ["John chapter three, let's look at verse sixteen", "John 3:16"], ["John chapter three, please verse sixteen", "John 3:16"], ["John three, I will read verse sixteen", "John 3:16"], ["John three, let us start from verse sixteen", "John 3:16"], ["John three and verse number sixteen", "John 3:16"], ["John chapter number three verse number sixteen", "John 3:16"],
 ["John three colon sixteen", "John 3:16"], ["John three vs sixteen", "John 3:16"], ["John three versus sixteen", "John 3:16"], ["John chapter three vessel sixteen", "John 3:16"], ["John chapter three first sixteen", "John 3:16"], ["John chapter tree verse sixteen", "John 3:16"], ["John chapter free verse sixteen", "John 3:16"],
 ["Romans chapter ate verse one", "Romans 8:1"], ["Luke chapter for verse eighteen", "Luke 4:18"], ["Matthew chapter sixth verse thirty three", "Matthew 6:33"], ["Matthew sixth chapter verse thirty three", "Matthew 6:33"],
 // follow-ups, John 3 in hand
 ["verse seventeen", "John 3:17", J3], ["the seventeenth verse", "John 3:17", J3], ["look at the seventeenth verse", "John 3:17", J3], ["same chapter verse twenty", "John 3:20", J3], ["the same chapter, verse twenty", "John 3:20", J3], ["the same book chapter four verse one", "John 4:1", J3],
 ["next chapter verse one", "John 4:1", J3], ["the next chapter, verse one", "John 4:1", J3], ["the previous chapter verse one", "John 2:1", J3], ["the chapter before verse one", "John 2:1", J3], ["chapter four of the same book verse one", "John 4:1", J3], ["go to chapter four verse one", "John 4:1", J3], ["still in John, chapter four verse one", "John 4:1", J3],
 ["down to verse twenty", "John 3:20", J3], ["let's jump to verse twenty", "John 3:20", J3], ["skip to verse twenty", "John 3:20", J3], ["the last verse of that chapter", "John 3:36", J3], ["the first verse", "John 3:1", J3], ["from the first verse", "John 3:1", J3], ["back to verse one", "John 3:1", J3], ["verses one to five", "John 3:1-5", J3],];

const heard = (line: string, hand: ParseContext = {}) => detect(line, bible, hand).detections;

describe("the ways a reference is said", () => {
  it.each(SAID)("%s", (say, want, hand) => {
    for (const frame of hand ? ["@", "Let's go to @"] : ["@", "Turn with me to @", "The Bible says in @", "And if you look at @, please"]) {
      const got = heard(frame.replace("@", say), hand);
      expect(got.map((d) => formatRef(d.ref)).some((r) => r === want || r.startsWith(`${want}-`)), `${frame} → ${got.map((d) => formatRef(d.ref))}`).toBe(true);
      // Nothing else sure enough to go up by itself.
      expect(got.filter((d) => formatRef(d.ref) !== want && d.confidence >= 0.85 && d.ref.verseStart !== undefined).map((d) => formatRef(d.ref))).toEqual([]);
    }
  });

  it("takes the book named, not the one in hand (a service had Acts 19 up, 2026-11-29)", () => {
    expect(heard("Verse eleven of Psalm forty two.", { book: 43, chapter: 19 }).map((d) => formatRef(d.ref))).toEqual(["Psalm 42:11"]);
  });
});

describe("a chapter mumbled in the book in hand", () => {
  it("stays where the passage is (2026-11-18)", () => {
    expect(heard("You know where Isaiah chapter ah, four?", { book: 22, chapter: 6, verse: 1 })).toEqual([]);
    // The half line before it has already let go of the chapter.
    expect(heard("You know where Isaiah chapter ah, four?", { book: 22, recent: [[22, 6]] })).toEqual([]);
    expect(heard("Isaiah chapter ah, four?").map((d) => formatRef(d.ref))).toEqual(["Isaiah 4"]);
  });
});

describe("words that only look like one", () => {
  it.each([
    "That is the last verse we read this morning.",
    "He was the first letter writer in the family.",
    "The first Psalm I ever learnt was from my mother.",
    "We will talk about it in the next chapter of our lives.",
    "I scored seventy six out of the whole class in two thousand and four.",
    "The last three verses of that song are the best.",
    "One of the acts of kindness, chapter closed.",
    "There is a job for you, number one.",
  ])("%s", (line) => {
    expect(heard(line, J3).filter((d) => d.confidence >= 0.85 && d.ref.verseStart !== undefined)).toEqual([]);
  });
});
