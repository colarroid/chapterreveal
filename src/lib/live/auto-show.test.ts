import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { shapeOf, type Translation } from "@/lib/scripture/bible";
import { detect, formatRef, refKey, type Detection } from "@/lib/scripture/parser";
import { saysVerse } from "./read-along";
import { scriptureIntent } from "./scripture-intent";
import { AUTO_REPEAT_MS, AutoShow, QUICK_TAKEDOWN_MS, TakeDowns, HAND_HOLD_MS, HOLD_MS, HOLD_NUMBER_MS, HOLD_TEEN_MS, holdMs, LATE_MS, LIST_MS, LISTED_SAID_MS, readiness, SAME_CHAPTER_CARE_MS, SETTLE_MS, STABLE_MS, repeatsTail, type OnScreen } from "./auto-show";

const kjv: Translation = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../data/bibles/kjv.json"), "utf8"));
const bible = shapeOf(kjv);

/** The readiness of the first detection in a partial transcript. */
const ready = (text: string, final = false) => {
  const d = detect(text, bible).detections[0];
  return d ? `${formatRef(d.ref)} ${readiness(text, d, bible, final)}` : "none";
};

describe("auto mode readiness", () => {
  it("fires on a complete reference at the end of the partial", () => {
    expect(ready("turn with me to John chapter three verse sixteen")).toBe("John 3:16 now");
    expect(ready("Romans 8:28")).toBe("Romans 8:28 now");
  });

  it("holds while the verse number may still grow", () => {
    expect(ready("Romans chapter eight verse twenty")).toBe("Romans 8:20 hold");
    expect(ready("Psalm one hundred and nineteen verse one")).toBe("Psalm 119:1 hold");
  });

  it("holds after \"Psalm one one\": it may be one one nine (Hope Nation, 2026-11-22)", () => {
    expect(ready("Let's read Psalms one one")).toBe("Psalm 1:1 hold");
    expect(holdMs("Let's read Psalms one one", detect("Let's read Psalms one one", bible).detections[0])).toBe(HOLD_TEEN_MS);
    // Finished, it reads as Psalm 119 (a chapter on its own waits for its verse, as any does).
    expect(ready("Let's read Psalms one one nine.", true)).toBe("Psalm 119 never");
    // Other books, and Psalm 1 said with something after, as before.
    expect(ready("Genesis one one")).toBe("Genesis 1:1 now");
    expect(ready("Psalm one one says")).toBe("Psalm 1:1 now");
  });

  it("waits on 'seventeen' where the chapter has a verse seventy too: the transcriber may settle on it (New Heritage, 2026-12-09)", () => {
    expect(ready("Luke chapter one verse seventeen")).toBe("Luke 1:17 hold");
    expect(ready("Luke chapter one verse seventeen", true)).toBe("Luke 1:17 now");
    // No verse sixty in John 3: "sixteen" goes up at once, as before.
    expect(ready("John three sixteen")).toBe("John 3:16 now");
  });

  it("holds when a range or list may follow", () => {
    expect(ready("John 3 verse 16 to")).toBe("John 3:16 hold");
    expect(ready("Proverbs 3, 5 and")).toBe("Proverbs 3:5 hold");
  });

  it("fires once other words follow the reference", () => {
    expect(ready("Romans chapter eight verse twenty says that")).toBe("Romans 8:20 now");
  });

  it("fires on a final transcript, unless it stopped on twenty, thirty…", () => {
    expect(ready("Romans chapter eight verse sixteen", true)).toBe("Romans 8:16 now");
    // The next stretch may carry on with the units (a real service: Luke 9:20
    // flashed up before 9:23).
    expect(ready("Luke chapter nine verse twenty", true)).toBe("Luke 9:20 hold");
    expect(ready("Luke chapter nine verse twenty says", true)).toBe("Luke 9:20 now");
  });

  it("holds longer after twenty, thirty… than after other words", () => {
    const hold = (text: string) => holdMs(text, detect(text, bible).detections[0]);
    expect(hold("Luke fourteen twenty")).toBe(HOLD_NUMBER_MS);
    expect(hold("Luke chapter nine verse twenty")).toBe(HOLD_NUMBER_MS);
    expect(hold("John 3 verse 16 to")).toBe(HOLD_MS);
  });

  it("never auto-shows a chapter alone", () => {
    expect(ready("Psalm twenty three")).toBe("Psalm 23 never");
    // John is a common name: "John two" alone is left to the operator.
    expect(ready("John two")).toBe("John 2 never");
  });

  it("auto-shows a common-name book followed by chapter and verse", () => {
    expect(ready("John three sixteen")).toBe("John 3:16 now");
    expect(ready("Acts two thirty eight")).toBe("Acts 2:38 now");
  });

  it("does not hold a short verse in a chapter that cannot reach 100", () => {
    expect(ready("Romans chapter eight verse one")).toBe("Romans 8:1 now");
  });
});

describe("AutoShow", () => {
  const partial = (a: AutoShow, text: string, final = false) => a.heard(detect(text, bible).detections, text, final, 100, 0);

  let shown: string[];
  let current: OnScreen | null;
  let auto: AutoShow;
  beforeEach(() => {
    vi.useFakeTimers();
    shown = [];
    current = null;
    auto = new AutoShow(bible, {
      current: () => current,
      show: (d) => {
        shown.push(formatRef(d.ref));
        current = { key: refKey(d.ref), ref: d.ref };
      },
    });
  });
  afterEach(() => vi.useRealTimers());

  it("waits on a number that may still grow, then shows the finished one", () => {
    partial(auto, "Romans eight twenty");
    expect(shown).toEqual([]);
    partial(auto, "Romans eight twenty eight");
    expect(shown).toEqual([]);
    vi.advanceTimersByTime(STABLE_MS);
    expect(shown).toEqual(["Romans 8:28"]);
    vi.advanceTimersByTime(2000);
    expect(shown).toEqual(["Romans 8:28"]);
  });

  it("shows a held number once the pause is long enough", () => {
    partial(auto, "Luke chapter nine verse twenty");
    expect(shown).toEqual([]);
    vi.advanceTimersByTime(HOLD_NUMBER_MS - 1);
    expect(shown).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(shown).toEqual(["Luke 9:20"]);
  });

  it("doesn't put up a verse said a while ago, sent once the connection came back (Hope Nation, 2026-11-22)", () => {
    const cards: string[] = [];
    const late = new AutoShow(bible, { current: () => null, show: (d) => void shown.push(formatRef(d.ref)), onDecision: (d, outcome) => void cards.push(`${formatRef(d.ref)} ${outcome}`) });
    const text = "Romans fifteen verse eighteen.";
    late.heard(detect(text, bible).detections, text, true, LATE_MS + 1000, 0);
    vi.advanceTimersByTime(5000);
    expect(shown).toEqual([]);
    expect(cards).toEqual(["Romans 15:18 card"]);
    // Said just now: up as usual.
    late.heard(detect(text, bible).detections, text, true, 300, 0);
    vi.advanceTimersByTime(100);
    expect(shown).toEqual(["Romans 15:18"]);
  });

  it("puts up a chapter asked for, at verse 1, unless a verse of it is up", () => {
    const text = "If you can help me go there, Philippians two,";
    const asked = detect(text, bible).detections.map((d) => ({ ...d, asked: true }));
    auto.heard(asked, text, true, 100, 0);
    expect(shown).toEqual(["Philippians 2"]);
    current = { key: "x", ref: { book: asked[0].ref.book, chapter: 2, verseStart: 3 } };
    shown = [];
    auto.heard(asked, text, true, 100, 0);
    expect(shown).toEqual([]);
  });

  it("a chapter asked for and its verse said straight after: verse 1, then the verse", () => {
    // Grace Assembly, 2026-11: "Turn with me to the book of Genesis chapter four" … "verse three."
    const text = "Turn with me to the book of Genesis chapter four";
    auto.heard(detect(text, bible).detections.map((d) => ({ ...d, asked: true })), text, true, 100, 0);
    vi.advanceTimersByTime(4800);
    const ctx = detect(text, bible).context;
    auto.heard(detect("verse three.", bible, ctx).detections, "verse three.", true, 100, 0);
    vi.advanceTimersByTime(1000);
    expect(shown).toEqual(["Genesis 4", "Genesis 4:3"]);
  });

  it("moves the chapter asked for to the verse described, only while that chapter is up", () => {
    const text = "If you can help me go there, Philippians two,";
    const asked = detect(text, bible).detections.map((d) => ({ ...d, asked: true }));
    const found = (verse: number): Detection => ({ ref: { book: asked[0].ref.book, chapter: 2, verseStart: verse }, start: 0, end: 4, confidence: 0.7, kind: "paraphrase", inChapterUp: true });
    // Not up: nothing.
    auto.heard([found(3)], "said", true, 100, 0);
    expect(shown).toEqual([]);
    auto.heard(asked, text, true, 100, 0);
    vi.advanceTimersByTime(20_000);
    auto.heard([found(3)], "said", true, 100, 0);
    expect(shown).toEqual(["Philippians 2", "Philippians 2:3"]);
  });

  it("never shows a chapter on its own, or a loose reference", () => {
    partial(auto, "Psalm twenty three", true);
    partial(auto, "Numbers six twenty four", true);
    vi.advanceTimersByTime(2000);
    expect(shown).toEqual([]);
  });

  it("doesn't put up what is already up, and doesn't bring back what was just cleared", () => {
    partial(auto, "John 3:16 says", true);
    expect(shown).toEqual(["John 3:16"]);
    partial(auto, "John 3:16 again", true);
    expect(shown).toEqual(["John 3:16"]);
    current = null; // Esc
    partial(auto, "John 3:16 once more", true);
    expect(shown).toEqual(["John 3:16"]);
    vi.advanceTimersByTime(AUTO_REPEAT_MS);
    vi.setSystemTime(Date.now() + AUTO_REPEAT_MS);
    partial(auto, "John 3:16 later", true);
    expect(shown).toEqual(["John 3:16", "John 3:16"]);
  });

  it("widens the verse on screen when the preacher reads on", () => {
    partial(auto, "John 3:16 says", true);
    partial(auto, "John 3:16 to 18 says", true);
    expect(shown).toEqual(["John 3:16", "John 3:16-18"]);
  });

  // Today's services (2026-11-08): the half-heard words put a wrong verse up
  // in the chapter already showing, and the right one couldn't come back.
  it("waits for the finished sentence before changing verse within the chapter it just put up", () => {
    partial(auto, "In Galatians chapter five and verse number twenty two.", true);
    expect(shown).toEqual(["Galatians 5:22"]);
    partial(auto, "as selected in Galatians five three is");
    expect(shown).toEqual(["Galatians 5:22"]);
    partial(auto, "as selected in Galatians five twenty two, is", true);
    expect(shown).toEqual(["Galatians 5:22"]);
  });

  it("puts the right verse back when its own pick was misheard", () => {
    partial(auto, "Let's read Philippians chapter four verse seven.", true);
    partial(auto, "Philippians four eighteen.", true);
    partial(auto, "Philippians four seven.", true);
    expect(shown).toEqual(["Philippians 4:7", "Philippians 4:18", "Philippians 4:7"]);
  });

  it("still doesn't bring back a verse the operator stepped past", () => {
    partial(auto, "John 3:16 says", true);
    current = { key: "operator", ref: { book: 43, chapter: 3, verseStart: 17 } };
    partial(auto, "John 3:16 again", true);
    expect(shown).toEqual(["John 3:16"]);
  });

  it("stays instant for a new book or chapter, and once the care has passed", () => {
    partial(auto, "John 3:16 says", true);
    // Past a list's moment (LIST_MS): a new passage, heard half-way, goes straight up.
    vi.setSystemTime(Date.now() + LIST_MS);
    partial(auto, "Romans eight twenty eight says");
    vi.advanceTimersByTime(STABLE_MS);
    expect(shown).toEqual(["John 3:16", "Romans 8:28"]);
    vi.setSystemTime(Date.now() + SAME_CHAPTER_CARE_MS);
    partial(auto, "Romans eight thirty says");
    vi.advanceTimersByTime(STABLE_MS);
    expect(shown).toEqual(["John 3:16", "Romans 8:28", "Romans 8:30"]);
  });

  // Hope Nation, 8 November 2026: two passages announced, then read one after the other.
  it("keeps the first of a list of passages named together, and takes the next when the preacher turns to it", () => {
    partial(auto, "Two scriptures I'm gonna be using is Romans twelve one to two, that you know,", true);
    partial(auto, "I'm also to be using Matthew six twenty four to thirty four.", true);
    vi.setSystemTime(Date.now() + 4000);
    partial(auto, "Want to write that down. Romans twelve one to two", true);
    partial(auto, "and Matthew six twenty four to thirty four. Now, I found out", true);
    expect(shown).toEqual(["Romans 12:1-2"]);
    vi.setSystemTime(Date.now() + 9 * 60_000);
    partial(auto, "Matthew six verse twenty four. It says no one can serve two masters", true);
    expect(shown).toEqual(["Romans 12:1-2", "Matthew 6:24"]);
  });

  describe("one of a list, then said", () => {
    const text = (r: OnScreen["ref"]) => kjv.books[r.book][r.chapter - 1][(r.verseStart ?? 1) - 1];
    const listener = () =>
      new AutoShow(bible, {
        current: () => current,
        says: (ref, heard) => saysVerse(heard, text(ref), current ? text(current.ref) : ""),
        show: (d) => {
          shown.push(formatRef(d.ref));
          current = { key: refKey(d.ref), ref: d.ref };
        },
      });
    const quote = (book: number, chapter: number, verseStart: number): Detection => ({ ref: { book, chapter, verseStart }, confidence: 0.95, kind: "quote", start: 0, end: 4 });

    // City of Christ, 17 December 2026: named after another verse, quoted, and it never went up.
    it("puts it up as its words are said", () => {
      const a = listener();
      partial(a, "Second Corinthians chapter six verse eighteen.", true);
      partial(a, "John one twelve", true);
      a.listen("John one twelve said,", 0, 0);
      expect(shown).toEqual(["2 Corinthians 6:18"]);
      a.listen("John one twelve said, as many as received, to them he gave power to become", 0, 0);
      a.listen("John one twelve said, as many as received, to them he gave power to become sons of God", 0, 0);
      expect(shown).toEqual(["2 Corinthians 6:18", "John 1:12"]);
    });

    it("not when it's only named, nor long after", () => {
      const a = listener();
      partial(a, "Romans chapter twelve verse two, ", true);
      partial(a, "Philippians chapter four verse eight.", true);
      a.listen("be ye transformed by the renewing of your mind", 0, 0);
      expect(shown).toEqual(["Romans 12:2"]);
      vi.setSystemTime(Date.now() + LISTED_SAID_MS);
      a.listen("whatsoever things are true, whatsoever things are honest", 0, 0);
      expect(shown).toEqual(["Romans 12:2"]);
    });

    it("the verse just read doesn't come back from its last words, but does when it's named", () => {
      const a = listener();
      partial(a, "Psalm ninety one verse one", true);
      vi.setSystemTime(Date.now() + 9000);
      current = { key: refKey({ book: 18, chapter: 91, verseStart: 2 }), ref: { book: 18, chapter: 91, verseStart: 2 } };
      a.wentOn(refKey({ book: 18, chapter: 91, verseStart: 1 }), current.key);
      a.heard([quote(18, 91, 1)], "abide under the shadow of the almighty", true, 0, 0);
      expect(shown).toEqual(["Psalm 91:1"]);
      partial(a, "go back to Psalm ninety one verse one", true);
      expect(shown).toEqual(["Psalm 91:1", "Psalm 91:1"]);
    });
  });

  it("takes a new passage straight away once the one up is being read", () => {
    let reading = false;
    const reader = new AutoShow(bible, {
      current: () => current,
      reading: () => reading,
      show: (d) => {
        shown.push(formatRef(d.ref));
        current = { key: refKey(d.ref), ref: d.ref };
      },
    });
    partial(reader, "Romans 12:1 says", true);
    reading = true;
    partial(reader, "compare that with Ephesians 2:8 says", true);
    expect(shown).toEqual(["Romans 12:1", "Ephesians 2:8"]);
  });

  it("takes a new passage once the list's moment has passed", () => {
    partial(auto, "Romans 12:1 says", true);
    vi.setSystemTime(Date.now() + LIST_MS);
    partial(auto, "Ephesians 2:8 says", true);
    expect(shown).toEqual(["Romans 12:1", "Ephesians 2:8"]);
  });

  // Habitat, 5 November 2026: "John three sixteen" showed 3:6 on the way.
  it("waits for the rest of 'sixteen' before showing verse six", () => {
    partial(auto, "John three six");
    expect(shown).toEqual([]);
    vi.advanceTimersByTime(300);
    partial(auto, "John three sixteen");
    vi.advanceTimersByTime(STABLE_MS);
    expect(shown).toEqual(["John 3:16"]);
  });

  it("shows verse six when nothing more comes", () => {
    partial(auto, "John three six");
    vi.advanceTimersByTime(HOLD_TEEN_MS);
    expect(shown).toEqual(["John 3:6"]);
  });

  it("shows verse six at once when the sentence goes on, or the chapter has no sixteen", () => {
    partial(auto, "John three six says that which is born");
    vi.advanceTimersByTime(STABLE_MS);
    expect(shown).toEqual(["John 3:6"]);
    shown.length = 0;
    current = null;
    // Psalm 117 has two verses... Jude has 25; 3 John has 14 verses: "verse six" can't be sixteen.
    partial(auto, "Third John verse six");
    vi.advanceTimersByTime(STABLE_MS);
    expect(shown).toEqual(["3 John 1:6"]);
  });

  // Habitat, 8 November 2026: "Psalm forty four verse three" went 44:3, 4:4, then Isaiah 44:3.
  it("lets the verse just put up settle: another from half-heard words waits for the sentence", () => {
    partial(auto, "is this Psalm forty four verse three", true);
    vi.setSystemTime(Date.now() + 1000);
    partial(auto, "Psalm four four");
    vi.advanceTimersByTime(HOLD_NUMBER_MS);
    partial(auto, "Isaiah forty four verse three or");
    expect(shown).toEqual(["Psalm 44:3"]);
  });

  it("still takes another book straight away once the verse has settled, or from a finished sentence", () => {
    partial(auto, "Matthew six verse fourteen.", true);
    vi.setSystemTime(Date.now() + LIST_MS + SETTLE_MS);
    partial(auto, "Revelation three verse five says");
    vi.advanceTimersByTime(STABLE_MS);
    expect(shown).toEqual(["Matthew 6:14", "Revelation 3:5"]);
  });

  // City of Christ, 19 November 2026: the transcriber's first versions went up.
  it("doesn't put up a reference the transcriber is still revising", () => {
    partial(auto, "the book of Matthew chapter three sixteen");
    vi.advanceTimersByTime(200);
    partial(auto, "the book of Matthew chapter three sixteen to seventeen");
    vi.advanceTimersByTime(200);
    partial(auto, "the book of Matthew chapter three ten to seventeen. At the");
    vi.advanceTimersByTime(STABLE_MS);
    expect(shown).toEqual(["Matthew 3:10-17"]);
  });

  it("puts a reference up as soon as its line is finished, without the wait", () => {
    partial(auto, "So let us open to the book of Acts chapter five from verse three to four.", true);
    expect(shown).toEqual(["Acts 5:3-4"]);
  });

  it("goes up as soon as the transcriber's next update says the same", () => {
    partial(auto, "John three sixteen says");
    vi.advanceTimersByTime(180);
    expect(shown).toEqual([]);
    partial(auto, "John three sixteen says for God");
    expect(shown).toEqual(["John 3:16"]);
  });

  it("not on a repeat straight away (the same update twice): that waits", () => {
    partial(auto, "John three sixteen says");
    partial(auto, "John three sixteen says");
    expect(shown).toEqual([]);
    vi.advanceTimersByTime(STABLE_MS);
    expect(shown).toEqual(["John 3:16"]);
  });

  it("doesn't take the verse up, said again with the start of its number lost, as another verse", () => {
    partial(auto, "John chapter eight verse fifty eight.", true);
    partial(auto, "John chapter eight verse eight, when he was addressing the Jews", true);
    expect(shown).toEqual(["John 8:58"]);
    expect(repeatsTail({ book: 42, chapter: 8, verseStart: 58 }, { book: 42, chapter: 8, verseStart: 8 })).toBe(true);
    expect(repeatsTail({ book: 18, chapter: 119, verseStart: 105 }, { book: 18, chapter: 119, verseStart: 5 })).toBe(true);
    expect(repeatsTail({ book: 18, chapter: 119, verseStart: 127 }, { book: 18, chapter: 119, verseStart: 27 })).toBe(true);
    // Eighteen is one word: verse 8 after 18 is a real move.
    expect(repeatsTail({ book: 42, chapter: 3, verseStart: 18 }, { book: 42, chapter: 3, verseStart: 8 })).toBe(false);
  });

  it("forgets a held reference on cancel", () => {
    partial(auto, "Romans eight twenty");
    auto.cancel();
    vi.advanceTimersByTime(5000);
    expect(shown).toEqual([]);
  });
});

describe("AutoShow, after the operator picks a verse by hand", () => {
  const quote = (verse: number): Detection => ({ ref: { book: 39, chapter: 18, verseStart: verse }, start: 0, end: 10, confidence: 0.9, kind: "quote" });
  const named = (verse: number): Detection => ({ ref: { book: 39, chapter: 18, verseStart: verse }, start: 0, end: 10, confidence: 0.95, kind: "explicit" });
  it("doesn't follow the words for a moment, but still takes a verse named aloud", () => {
    let t = 0;
    const shown: string[] = [];
    const a = new AutoShow(bible, { current: () => null, show: (d) => void shown.push(String(d.ref.verseStart)), now: () => t, handAt: () => 1000 });
    t = 2000;
    a.heard([quote(2)], "x", true, 0, 0);
    a.heard([named(7)], "Matthew 18:7", true, 0, 0);
    t = 1000 + HAND_HOLD_MS + 1;
    a.heard([quote(3)], "x", true, 0, 0);
    expect(shown).toEqual(["7", "3"]);
  });
});

describe("AutoShow, when the preacher corrects the reference", () => {
  let shown: string[];
  let current: OnScreen | null;
  let auto: AutoShow;
  let ctx = {};
  const say = (text: string) => {
    const r = detect(text, bible, ctx);
    ctx = r.context;
    auto.heard(r.detections, text, true, 100, 0);
    vi.advanceTimersByTime(2500);
  };
  beforeEach(() => {
    vi.useFakeTimers();
    shown = [];
    current = null;
    ctx = {};
    auto = new AutoShow(bible, {
      current: () => current,
      show: (d) => {
        shown.push(formatRef(d.ref));
        current = { key: refKey(d.ref), ref: d.ref };
      },
    });
  });
  afterEach(() => vi.useRealTimers());

  // Habitat, 2026-11-15: Luke stayed up until the operator searched for Matthew.
  it("replaces the passage at once, not as the next of a list", () => {
    say("But in Luke fourteen one to Luke eighteen one to four,");
    say("it Matthew, I beg your pardon, Matthew, is he eighteen one to four?");
    expect(shown).toEqual(["Luke 18:1-4", "Matthew 18:1-4"]);
  });

  // Sons of God is Zion, 2026-11-15.
  it("takes 'Okay. Sorry. Hebrews eleven thirteen' straight after 1 Timothy 6:12", () => {
    say("Last one, First Timothy six verse twelve.");
    say("Okay. Sorry. Hebrews eleven thirteen. We'll come back");
    expect(shown).toEqual(["1 Timothy 6:12", "Hebrews 11:13"]);
  });

  // CLC Maryland, 2026-11-15.
  it("takes 'Oh, eighteen rather' in the chapter up", () => {
    say("In Revelations chapter three verse two?");
    say("Oh, eighteen rather.");
    expect(shown).toEqual(["Revelation 3:2", "Revelation 3:18"]);
  });

  it("still keeps a list of passages named together as a list", () => {
    say("Two scriptures today: Romans twelve one to two, and");
    say("Matthew six twenty four to thirty four.");
    expect(shown).toEqual(["Romans 12:1-2"]);
  });
});

describe("AutoShow, a verse said with no reference", () => {
  const JOHN = 42;
  const quote = (verse: number, confidence: number, kind: "quote" | "paraphrase" = "quote"): Detection => ({ ref: { book: JOHN, chapter: 12, verseStart: verse }, start: 0, end: 10, confidence, kind });
  let shown: string[];
  let readingNow: boolean;
  let auto: AutoShow;
  beforeEach(() => {
    vi.useFakeTimers();
    shown = [];
    readingNow = false;
    auto = new AutoShow(bible, { current: () => null, show: (d) => void shown.push(formatRef(d.ref)), readingNow: () => readingNow });
  });
  afterEach(() => vi.useRealTimers());

  it("keeps a Likely one, nearby (0.75) or from anywhere (0.7), a card; a Clear one goes up", () => {
    auto.heard([quote(24, 0.7)], "a line", true, 100, 0);
    auto.heard([quote(25, 0.75)], "a line", true, 100, 0);
    expect(shown).toEqual([]);
    auto.heard([quote(26, 0.9)], "a line", true, 100, 0);
    expect(shown).toEqual(["John 12:26"]);
  });

  it("puts a verse in the preacher's own words up", () => {
    auto.heard([quote(26, 0.7, "paraphrase")], "the Bible says", true, 0, 0);
    expect(shown).toEqual(["John 12:26"]);
  });

  it("never over the verse on screen while it's being read; a clear one still goes up", () => {
    readingNow = true;
    auto.heard([quote(25, 0.7, "paraphrase")], "the Bible says", true, 0, 0);
    expect(shown).toEqual([]);
    auto.heard([quote(26, 0.9)], "a line", true, 100, 0);
    expect(shown).toEqual(["John 12:26"]);
  });

  it("goes up straight after a passage auto mode put up (not a list being announced)", () => {
    let current: OnScreen | null = null;
    const a = new AutoShow(bible, { current: () => current, show: (d) => { shown.push(formatRef(d.ref)); current = { key: refKey(d.ref), ref: d.ref }; } });
    a.heard(detect("Turn to Romans eight twenty eight", bible).detections, "Turn to Romans eight twenty eight", true, 100, 0);
    a.heard([quote(24, 0.7, "paraphrase")], "the Bible says", true, 0, 0);
    expect(shown).toEqual(["Romans 8:28", "John 12:24"]);
  });

  it("a paraphrase arriving doesn't drop a reference still being said", () => {
    auto.heard(detect("Luke chapter nine verse twenty", bible).detections, "Luke chapter nine verse twenty", false, 100, 0);
    auto.heard([quote(24, 0.7, "paraphrase")], "the Bible says", true, 0, 0);
    vi.advanceTimersByTime(HOLD_NUMBER_MS);
    expect(shown).toEqual(["John 12:24", "Luke 9:20"]);
  });
});


describe("AutoShow, its decisions for the service's record", () => {
  const verse = (v: number, confidence = 0.95, kind: Detection["kind"] = "explicit"): Detection => ({ ref: { book: 42, chapter: 3, verseStart: v }, start: 0, end: 10, confidence, kind });
  it("says what went up, what it held back and why, and what's left as a card", () => {
    let current: OnScreen | null = null;
    const log: string[] = [];
    const a = new AutoShow(bible, {
      current: () => current,
      show: (d) => void (current = { key: refKey(d.ref), ref: d.ref }),
      handAt: () => Date.now(),
      onDecision: (d, outcome, reason) => void log.push(`${formatRef(d.ref)} ${outcome}${reason ? ` (${reason})` : ""}`),
    });
    a.heard([verse(16)], "John 3:16", true, 0, 0);
    a.heard([verse(17, 0.9, "quote")], "words of verse 17", true, 0, 0);
    a.heard([verse(18, 0.7, "quote")], "words of verse 18", true, 0, 0);
    expect(log).toEqual(["John 3:16 shown", "John 3:17 held (operator just picked one)", "John 3:18 card (Likely)"]);
  });
});

describe("AutoShow, a Likely verse the AI confirmed", () => {
  const checked: Detection = { ref: { book: 42, chapter: 12, verseStart: 24 }, start: 0, end: 10, confidence: 0.9, kind: "quote", checked: true };
  it("goes up, but not over a verse being read, and doesn't drop a reference still being said", () => {
    vi.useFakeTimers();
    const shown: string[] = [];
    let readingNow = true;
    const a = new AutoShow(bible, { current: () => null, show: (d) => void shown.push(formatRef(d.ref)), readingNow: () => readingNow });
    a.heard([checked], "words", true, 0, 0);
    expect(shown).toEqual([]);
    readingNow = false;
    a.heard(detect("Luke chapter nine verse twenty", bible).detections, "Luke chapter nine verse twenty", false, 100, 0);
    a.heard([{ ...checked, ref: { book: 42, chapter: 12, verseStart: 25 } }], "words", true, 0, 0);
    vi.advanceTimersByTime(HOLD_NUMBER_MS);
    expect(shown).toEqual(["John 12:25", "Luke 9:20"]);
    vi.useRealTimers();
  });
});

// The Hope Nation Church, 2026-11-29: quotes and paraphrases put up by Auto,
// nearly all the right verse, taken down within seconds, again and again.
describe("a church that takes recognised verses down", () => {
  const verse = (v: number, confidence: number, kind: Detection["kind"]): Detection => ({ ref: { book: 42, chapter: 3, verseStart: v }, start: 0, end: 10, confidence, kind });

  it("after two quick take-downs, quotes and paraphrases stay cards for the rest of the service", () => {
    const t = new TakeDowns();
    t.record("svc", "quote", 6000);
    expect(t.cardsOnly("svc")).toBe(false);
    t.record("svc", "paraphrase", 7000);
    expect(t.cardsOnly("svc")).toBe(true);
    // A new service starts afresh.
    expect(t.cardsOnly("next")).toBe(false);
  });

  it("two quote cards put up by hand while they're cards: Auto shows quotes again (SOGIZ, 2026-11-29)", () => {
    const t = new TakeDowns();
    // Before any take-downs, a card shown by hand changes nothing.
    t.shownByHand("svc", "quote");
    t.record("svc", "quote", 6000);
    t.record("svc", "quote", 6000);
    expect(t.cardsOnly("svc")).toBe(true);
    t.shownByHand("svc", "explicit");
    t.shownByHand("svc", "quote");
    expect(t.cardsOnly("svc")).toBe(true);
    t.shownByHand("svc", "paraphrase");
    expect(t.cardsOnly("svc")).toBe(false);
    // Taken down twice more: cards again.
    t.record("svc", "quote", 5000);
    t.record("svc", "quote", 5000);
    expect(t.cardsOnly("svc")).toBe(true);
  });

  it("only counts quick ones, and only quotes and paraphrases", () => {
    const t = new TakeDowns();
    t.record("svc", "quote", QUICK_TAKEDOWN_MS + 1000);
    t.record("svc", "explicit", 3000);
    t.record("svc", "followup", 3000);
    expect(t.cardsOnly("svc")).toBe(false);
  });

  it("references named still go up, and the passage up read on; quotes are held", () => {
    let current: OnScreen | null = null;
    const log: string[] = [];
    const a = new AutoShow(bible, {
      current: () => current,
      show: (d) => void (current = { key: refKey(d.ref), ref: d.ref }),
      quotesAsCards: () => true,
      onDecision: (d, outcome, reason) => void log.push(`${formatRef(d.ref)} ${outcome}${reason ? ` (${reason})` : ""}`),
    });
    a.heard([verse(16, 0.95, "explicit")], "John 3:16", true, 0, 0);
    a.heard([verse(17, 0.9, "quote")], "words of verse 17", true, 0, 0);
    a.heard([verse(18, 0.7, "paraphrase")], "the Bible says", true, 0, 0);
    a.heard([verse(3, 0.9, "quote")], "words of verse 3", true, 0, 0);
    a.heard([{ ...verse(1, 0.9, "quote"), ref: { book: 0, chapter: 1, verseStart: 1 } }], "in the beginning", true, 0, 0);
    expect(log).toEqual(["John 3:16 shown", "John 3:17 shown", "John 3:18 held (operator takes these down)", "John 3:3 held (operator takes these down)", "Genesis 1:1 held (operator takes these down)"]);
  });
});

describe("AutoShow in prayer", () => {
  it("holds a verse quoted or in other words as a card, puts one named up", () => {
    let current: OnScreen | null = null;
    const log: string[] = [];
    const a = new AutoShow(bible, {
      current: () => current,
      show: (d) => void (current = { key: refKey(d.ref), ref: d.ref }),
      inPrayer: () => true,
      onDecision: (d, outcome, reason) => void log.push(`${formatRef(d.ref)} ${outcome}${reason ? ` (${reason})` : ""}`),
    });
    // "Your word says in the beginning was the Word" (Habitat, 2026-11-29).
    a.heard([{ ref: { book: 42, chapter: 1, verseStart: 1 }, start: 0, end: 10, confidence: 0.9, kind: "quote" }], "your word says in the beginning was the word", true, 0, 0);
    expect(current).toBeNull();
    expect(log).toEqual(["John 1:1 held (prayer)"]);
    // "Psalm one thirty two verse fifteen says" between prayers (Habitat, 2026-11): a reading.
    a.heard([{ ref: { book: 18, chapter: 132, verseStart: 15 }, start: 0, end: 10, confidence: 0.95, kind: "explicit" }], "Psalm 132:15 says", true, 0, 0);
    expect(formatRef((current as OnScreen | null)!.ref)).toBe("Psalm 132:15");
  });
});

describe("auto mode and what the preacher means by a passage (lib/live/scripture-intent.ts)", () => {
  let shown: string[];
  let held: string[];
  let a: AutoShow;
  const verses = (d: Detection) => [kjv.books[d.ref.book][d.ref.chapter - 1][(d.ref.verseStart ?? 1) - 1]];
  beforeEach(() => {
    vi.useFakeTimers();
    shown = [];
    held = [];
    a = new AutoShow(bible, {
      current: () => null,
      show: (d) => void shown.push(formatRef(d.ref)),
      onDecision: (d, outcome, reason) => void (outcome === "held" && held.push(`${formatRef(d.ref)}: ${reason}`)),
      intent: (d, text) => scriptureIntent({ before: "", line: text, start: d.start, end: d.end, verses: verses(d) }),
    });
  });
  afterEach(() => vi.useRealTimers());
  const say = (text: string, final = false) => a.heard(detect(text, bible).detections, text, final, 0, 0);

  it("'the Bible says in Proverbs 3:5 that we should trust in the Lord': a card, not the screen", () => {
    say("The Bible says in Proverbs 3:5 that we should trust in the Lord");
    say("The Bible says in Proverbs 3:5 that we should trust in the Lord.", true);
    vi.advanceTimersByTime(3000);
    expect(shown).toEqual([]);
    expect(held).toEqual(["Proverbs 3:5: talked about, not read"]);
  });

  it("no slower than before: a reference that can't be told yet goes up after the same short wait", () => {
    say("The Bible says in Proverbs 3:5");
    vi.advanceTimersByTime(STABLE_MS);
    expect(shown).toEqual(["Proverbs 3:5"]);
  });

  it("read after 'the Bible says in', it goes up as soon as its words come", () => {
    say("The Bible says in Philippians 4:6");
    say("The Bible says in Philippians 4:6, be careful for nothing; but in every thing by prayer");
    vi.advanceTimersByTime(STABLE_MS + 100);
    expect(shown).toEqual(["Philippians 4:6"]);
  });

  it("'turn with me' goes up at once, as before", () => {
    say("Turn with me to John 3:16 and");
    say("Turn with me to John 3:16 and let us read");
    vi.advanceTimersByTime(STABLE_MS);
    expect(shown).toEqual(["John 3:16"]);
  });
});

describe("auto mode and verses heard offline (Detection.offline)", () => {
  it("a verse number heard by this computer's own model is a card; a verse recognised by its words still goes up", () => {
    vi.useFakeTimers();
    const shown: string[] = [];
    const held: string[] = [];
    const a = new AutoShow(bible, {
      current: () => null,
      show: (d) => void shown.push(formatRef(d.ref)),
      onDecision: (d, outcome, reason) => void (outcome === "held" && held.push(`${formatRef(d.ref)}: ${reason}`)),
    });
    const text = "Isaiah sixty five verse one, arise and shine.";
    a.heard(detect(text, bible).detections.map((d) => ({ ...d, offline: true })), text, true, 0, 0);
    vi.advanceTimersByTime(3000);
    expect(shown).toEqual([]);
    expect(held).toEqual(["Isaiah 65:1: heard offline: check before showing"]);
    const quote: Detection = { ref: { book: 22, chapter: 60, verseStart: 1 }, start: 0, end: 10, confidence: 0.9, kind: "quote" };
    a.heard([quote], "Arise, shine; for thy light is come", true, 0, 0);
    vi.advanceTimersByTime(3000);
    expect(shown).toEqual(["Isaiah 60:1"]);
    vi.useRealTimers();
  });
});
