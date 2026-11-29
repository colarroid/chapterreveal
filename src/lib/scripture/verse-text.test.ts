import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import type { Translation } from "./bible";
import { quoteConfidence, quotePlaces, recogniseQuote, VerseTextIndex, withLineBefore, type VerseHit } from "./verse-text";

const kjv: Translation = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../data/bibles/kjv.json"), "utf8"));
const PSALMS = 18;
let index: VerseTextIndex;
const ref = (h: { book: number; chapter: number; verse: number } | null) => (h ? `${h.book}:${h.chapter}:${h.verse}` : null);

beforeAll(async () => {
  const t0 = performance.now();
  index = await VerseTextIndex.build(kjv, Infinity);
  console.log(`built in ${Math.round(performance.now() - t0)} ms`);
});

describe("following a reading (Psalm 91 at a real service)", () => {
  // The congregation's lines as the transcriber heard them, mishearings and all.
  const LINES: [string, number][] = [
    ["Cause I dwell in the secret place of the most high. I shall abide under the shadow of the almighty.", 1],
    ["I will say of the Lord, he is my refuge and my fortress. My God in him will I trust.", 2],
    ["Surely he will deliver me from the snare of the fowler. And from the noise and pestilence.", 3],
    ["He will cover me with his feathers. And under his wings will I take", 4],
    ["I shall not be afraid of the terror by night. Nor of the arrow that flies by day", 5],
    ["For he shall give his angels charge over me. To keep me in all my ways.", 11],
    ["I shall tread upon the lion and the cobra. The young lion and the serpent, I will trample underfoot.", 13],
    // Personalised: "because I have set my love upon him" for "because he hath set his love upon me".
    ["Because I have set my love upon him. He will deliver me. He will set me on high.", 14],
    ["Because I have known his name. I will call upon him. And he will answer me. He will be with me in trouble.", 15],
  ];

  it.each(LINES)("%s -> verse %i", (line, verse) => {
    const hit = index.match(line, { book: PSALMS, chapter: 91 });
    expect(ref(hit)).toBe(`${PSALMS}:91:${verse}`);
    expect(hit?.confident).toBe(true);
  });
});

const QUOTES: [string, string][] = [
  ["The Bible says the blood of Jesus speaketh better things than the blood of Abel", "57:12:24"], // Hebrews 12:24
  ["have not given you the spirit of fear. But the power of love and a sound mind.", "54:1:7"], // 2 Timothy 1:7
  ["Far above principalities and powers. Above every name that has been named not only in this world, but that is to come", "48:1:21"], // Ephesians 1:21
];

describe("scripture quoted without a reference (same service)", () => {
  it.each(QUOTES)("%s", (line, want) => {
    const hit = index.match(line);
    expect(ref(hit)).toBe(want);
  });

  it("finds nothing in ordinary preaching", () => {
    const hit = index.match("I want you to know that God has heard you and I want you to say father I thank you");
    expect(hit?.confident ?? false).toBe(false);
  });
});

describe("what to do with a verse recognised from its words", () => {
  const GENESIS = 0;
  const hit = (chapter: number, verse: number, phrases: number, book = GENESIS): VerseHit => ({ book, chapter, verse, score: 3, phrases, plain: 0, confident: true });
  const nothing = { current: null, named: null, recent: [] };

  it("reads on from the verse on screen", () => {
    const places = { current: { book: GENESIS, chapter: 41, verse: 33 }, named: { book: GENESIS, chapter: 41 }, recent: [] };
    expect(quoteConfidence(hit(41, 34, 3), places)).toBe(0.9);
    expect(quoteConfidence(hit(41, 35, 3), places)).toBe(0.9);
  });

  it("needs most of a verse to be clear about a jump within the chapter (verse 44 over 41, from 'Then Pharaoh said to Joseph, I am…')", () => {
    const places = { current: { book: GENESIS, chapter: 41, verse: 41 }, named: { book: GENESIS, chapter: 41 }, recent: [] };
    // Likely: shown by itself, but not over verse 41 while it's being read (auto-show.ts).
    expect(quoteConfidence(hit(41, 44, 3), places)).toBe(0.75);
    expect(quoteConfidence(hit(41, 44, 7), places)).toBe(0.9);
    expect(quoteConfidence(hit(41, 15, 3), places)).toBe(0.75);
  });

  it("goes back to a chapter that was up lately, on enough of a verse (Genesis 41 under Psalm 105)", () => {
    const places = { current: { book: PSALMS, chapter: 105, verse: 15 }, named: { book: PSALMS, chapter: 105 }, recent: [{ book: PSALMS, chapter: 105 }, { book: GENESIS, chapter: 41 }] };
    expect(quoteConfidence(hit(41, 15, 5), places)).toBe(0.9);
    expect(quoteConfidence(hit(41, 15, 2), places)).toBe(0.75);
    // Looked for there too, after the passage in hand.
    expect(quotePlaces(places)).toEqual([{ book: PSALMS, chapter: 105, verse: 15 }, { book: GENESIS, chapter: 41 }]);
  });

  it("takes any verse of the chapter named with nothing up yet, and suggests the rest", () => {
    expect(quoteConfidence(hit(2, 7, 3, 52), { ...nothing, named: { book: 52, chapter: 2 } })).toBe(0.9);
    expect(quoteConfidence(hit(2, 7, 9, 52), nothing)).toBe(0.7);
  });

  it("doesn't offer a verse from nowhere near on a common phrase", () => {
    const offering = index.match("I know the redemption date is going to be before the month of November come to an end. But if you have it now, write the amount, envelope it,");
    expect(offering && quoteConfidence(offering, nothing)).toBeNull();
    // The quotations above still are.
    for (const [line] of QUOTES) expect(quoteConfidence(index.match(line)!, nothing)).toBe(0.7);
  });
});

describe("a psalm with a refrain, read verse by verse (Hope Nation, 2026-11-15)", () => {
  // Psalm 136, every verse ending "for his mercy endureth for ever".
  it.each([2, 3, 5, 8, 13, 17, 21, 25])("follows on to verse %i", (verse) => {
    const text = kjv.books[PSALMS][135][verse - 1];
    const hit = index.match(text, { book: PSALMS, chapter: 136, verse: verse - 1 });
    expect(ref(hit)).toBe(`${PSALMS}:136:${verse}`);
    expect(hit?.confident).toBe(true);
  });
});

describe("a verse named a chapter off, then quoted (Hope Nation, 2026-11-15)", () => {
  // "Psalm one thirty eight verse twenty three": Psalm 138 has 8 verses.
  const misspoke = { book: 18, chapter: 138, verse: 23 };
  const heard = "Lord, come and search me. Psalm one thirty eight verse twenty three says, search me, oh God, and know my heart";
  const best = (places: Parameters<typeof quotePlaces>[0]) => {
    let hit: VerseHit | null = null;
    for (const p of quotePlaces(places)) {
      const h = index.match(heard, p);
      if (h?.confident && (!hit || h.score > hit.score)) hit = h;
    }
    return hit;
  };

  it("puts up the verse meant, Psalm 139:23", () => {
    const places = { current: null, named: null, recent: [], misspoke };
    const hit = best(places)!;
    expect(`${hit.chapter}:${hit.verse}`).toBe("139:23");
    expect(quoteConfidence(hit, places)).toBe(0.9);
  });

  it("only for that verse number, one chapter away", () => {
    const hit = best({ current: null, named: null, recent: [], misspoke })!;
    expect(quoteConfidence(hit, { current: null, named: null, recent: [], misspoke: { ...misspoke, verse: 22 } })).not.toBe(0.9);
    expect(quoteConfidence(hit, { current: null, named: null, recent: [], misspoke: { ...misspoke, chapter: 137 } })).not.toBe(0.9);
    expect(quoteConfidence(hit, { current: null, named: null, recent: [] })).not.toBe(0.9);
  });
});

// Harvesting Faith, 2026-11-18: "Psalm ninety five, he says we enter his gate
// with thanksgiving, his court with praise" is Psalm 100:4.
describe("a chapter named wrongly, its verse quoted", () => {
  it("is the verse quoted, from another chapter of the book: Clear", () => {
    const heard = "Psalmist says in Psalm ninety five, he says we enter his gate with thanksgiving, his court with praise.";
    const psalm95 = { book: PSALMS, chapter: 95 };
    const places = { current: null, named: psalm95, recent: [] };
    const hit = quotePlaces(places).map((p) => index.match(heard, p)).find((h) => h?.confident)!;
    expect(hit).toMatchObject({ book: PSALMS, chapter: 100, verse: 4 });
    expect(quoteConfidence(hit, places)).toBe(0.7);
    expect(quoteConfidence(hit, { ...places, misnamed: psalm95 })).toBe(0.9);
    // Not another book's verse.
    expect(quoteConfidence({ ...hit, book: PSALMS + 1 }, { ...places, misnamed: psalm95 })).not.toBe(0.9);
  });
});

describe("the line's own words carry a quote (30 sermons, 2026-11-29)", () => {
  // Quotes are looked for in the passages in view (a verse from nowhere goes
  // to the paraphrase search instead), so each chapter has been read lately.
  const places = { current: null, named: null, recent: [{ book: 49, chapter: 4 }, { book: 48, chapter: 3 }], misspoke: null };
  const kjvOnly = () => [{ index, id: "kjv" }];
  it("a verse quoted is still found: Philippians 4:19, Ephesians 3:20", () => {
    const a = recogniseQuote(kjvOnly(), "My God shall supply all your needs according to his riches in glory", places, "My God shall supply all your needs according to his riches in glory");
    expect(a && `${a.hit.book}:${a.hit.chapter}:${a.hit.verse}`).toBe("49:4:19");
    const b = recogniseQuote(kjvOnly(), "unto him that is able to do exceeding abundantly above all that we ask or think", places, "unto him that is able to do exceeding abundantly above all that we ask or think");
    expect(b && `${b.hit.book}:${b.hit.chapter}:${b.hit.verse}`).toBe("48:3:20");
  });
  it("not the line after one ('Come on now.' after a verse)", () => {
    const before = "my God shall supply all your need according to his riches in glory by Christ Jesus";
    const line = "Come on now.";
    expect(recogniseQuote(kjvOnly(), withLineBefore(before, line), places, line)).toBeNull();
  });
});

