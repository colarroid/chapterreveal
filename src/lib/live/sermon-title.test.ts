import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { shapeOf, type Translation } from "@/lib/scripture/bible";
import { findTitleCue, TitleTracker, titlePassage, titlePassages, typedPassages, TITLE_WINDOW_MS, PASSAGE_AFTER_MS, type HeardTitle } from "./sermon-title";

describe("findTitleCue", () => {
  it.each([
    ["So, I titled this crossing over into transformation.", true],
    ["As we wrap up this series today, like I said, I've titled this blessed to be a blessing.", true],
    ["All right, very quickly, the title of my sermon is simply this, the power of God.", true],
    ["My subject this morning is the empowered gift.", true],
    ["I wanna teach you a message that's titled", true],
    ["titled today's message a heart that remembers.", true],
    ["And our topic for this morning is David's coronation and the capture of Jerusalem.", true],
    ["And this morning I will talk about leading.", false],
    ["So I want to talk about confession of faith.", false],
  ])("hears %s", (text, strong) => {
    expect(findTitleCue(text)).toMatchObject({ strong });
  });

  it.each([
    "Next is our congressional hymn titled To God Be the Glory.",
    "So the next song is titled Oh Lord God of Israel.",
    "the title of the hymn is Onward Christian Soldiers.",
    "is from Valerie and is titled God's faithfulness. Her testimony",
    "I never collected a dime. Even though I was entitled to it.",
    "Okay. God bless you. I will talk about you later.",
  ])("never treats %s as a clear title (the AI judges it)", (text) => {
    expect(findTitleCue(text)?.strong ?? null).not.toBe(true);
  });

  it("sends another meeting's topic to the AI, never up on its own words", () => {
    // The AI is the judge (it said this wasn't the sermon at New Heritage, 2026-12-13); a word is never enough to drop it.
    expect(findTitleCue("the topic is how to attract divine visitation.", "The mid week service will hold on Wednesday at six PM, and")).toMatchObject({ strong: false });
  });
});

describe("TitleTracker", () => {
  it("hears the title out, across lines, then the passage named after it", () => {
    const titles: HeardTitle[] = [];
    const passages: string[] = [];
    const t = new TitleTracker((h) => titles.push(h), (_h, after, before) => passages.push(`${before} | ${after}`));
    t.heard("We're gonna keep at it. I wanna teach you a message that's titled", 0);
    t.heard("getting ready to receive. Getting ready to what? Receive.", 2_000);
    for (let at = 3_000; at <= TITLE_WINDOW_MS + 1_000; at += 1_000) t.tick(at);
    expect(titles).toHaveLength(1);
    expect(titles[0].text).toContain("getting ready to receive");
    expect(titles[0].before).toContain("keep at it");
    t.heard("Acts twenty verse thirty five.", 20_000);
    t.tick(PASSAGE_AFTER_MS + 1);
    expect(passages[0]).toContain("Acts twenty verse thirty five");
  });

  it("after a clear title, a plain 'I want to talk about' isn't another", () => {
    const titles: HeardTitle[] = [];
    const t = new TitleTracker((h) => titles.push(h));
    t.heard("I titled this the power of God. The power of God.", 0);
    for (let at = 1_000; at <= 30_000; at += 1_000) t.tick(at);
    t.heard("Now I want to talk about my experience when I was in the bank.", 40_000);
    for (let at = 41_000; at <= 80_000; at += 1_000) t.tick(at);
    expect(titles).toHaveLength(1);
  });
});

describe("titlePassage", () => {
  const shape = shapeOf(JSON.parse(fs.readFileSync("data/bibles/kjv.json", "utf8")) as Translation);
  it.skipIf(!fs.existsSync("data/bibles/kjv.json"))("takes the chapter and verse named after the title", () => {
    expect(titlePassage("I've titled this blessed to be a blessing. I love to read from Genesis 12 from verse 1 to 3.", "", shape)).toBe("Genesis 12:1-3");
    expect(titlePassage("A heart that remembers. The book of Deuteronomy chapter two, chapter eight. Deuteronomy eight two.", "", shape)).toBe("Deuteronomy 8:2");
    expect(titlePassage("this morning I will talk about leading.", "Luke chapter 8 in verse 22.", shape)).toBe("Luke 8:22");
    expect(titlePassage("Every time you saw the move of God in the book of Acts, they were always in company.", "", shape)).toBe("");
  });
  it("stacks the passages named with the title, one per chapter, up to three", () => {
    // The Habitat Church, 2026-10-28.
    const after = "the topic is striving for mastery. Striving for mastery. And our anchor scripture is First Corinthians nine verse twenty five. First Corinthians nine verse twenty five. We'll be reading the KJV version. We have other references. Please, can we read? Philippians three verse thirteen to fourteen. Philippians three verse thirteen Brethren";
    expect(titlePassages(after, "", shape)).toEqual(["1 Corinthians 9:25", "Philippians 3:13-14"]);
    expect(titlePassages("Genesis 12 verse 1. Genesis 12 verse 4. Hebrews 11 verse 8. Romans 4 verse 3. James 2 verse 23.", "", shape)).toEqual(["Genesis 12:1", "Hebrews 11:8", "Romans 4:3"]);
  });
  it("writes out the passages the operator typed", () => {
    expect(typedPassages("gen 12 1-3;  heb 11:8 ;", shape)).toEqual(["Genesis 12:1-3", "Hebrews 11:8"]);
    expect(typedPassages("Genesis 12; Our anchor text; Romans 4:3; James 2:23", shape)).toEqual(["Genesis 12", "Our anchor text", "Romans 4:3"]);
    expect(typedPassages("", shape)).toEqual([]);
  });
});

describe("sermon heard as seminar", () => {
  it.each(["So today's seminar is titled the life of Christ in us.", "The title of today's seminar is the life of Christ in us."])("hears %s", (text) => {
    expect(findTitleCue(text)?.strong).toBe(true);
  });
});

describe("the wide net", () => {
  it.each(["So today's teaching session is titled the life of Christ in us.", "The theme of this morning's word is faith that works.", "The topic of the day is the life of Christ in us."])("sends %s to the AI, as a plain cue", (text) => {
    expect(findTitleCue(text)).toMatchObject({ strong: false });
  });

  it("keeps the last few minutes to look back over", () => {
    const t = new TitleTracker(() => {});
    t.heard("What the Lord laid on my heart, I call it the life of Christ in us.", 0);
    t.heard("Can you say the life of Christ in us?", 2_000);
    expect(t.lookBack()).toContain("I call it the life of Christ in us");
    t.reset();
    expect(t.lookBack()).toBe("");
  });
});

describe("more ways a title is announced (full scan, 2026-12-15)", () => {
  it.each([
    ["And today, my sermon just changed right now. And I want to call it the goodness of God that comes when you follow him.", true],
    ["Alright, ehm, I want to just show you about something I tagged, the mind of Christ which is the winning mindset.", true],
    ["In the name of Jesus, we'll be looking at wonders of spiritual authority.", false],
    ["So we'll be bringing this series to a close this as we talk about cultivating a grateful heart.", false],
    ["So I must take a few moments before I go to my meat to talk to you about the doctrine of revelation.", false],
    ["And that takes me to the next subject matter. Are you a wheat?", false],
  ])("hears %s", (text, strong) => {
    expect(findTitleCue(text)).toMatchObject({ strong });
  });

  it("hears another speaker's title well after the first", () => {
    const titles: HeardTitle[] = [];
    const t = new TitleTracker((h) => titles.push(h));
    t.heard("And our topic for this morning is David's coronation and the capture of Jerusalem.", 0);
    for (let at = 1_000; at <= 30_000; at += 1_000) t.tick(at);
    t.heard("So we'll be bringing this series to a close as we talk about cultivating a grateful heart.", 5 * 60_000);
    for (let at = 5 * 60_000; at <= 6 * 60_000; at += 1_000) t.tick(at);
    expect(titles).toHaveLength(1);
    t.heard("So we'll be bringing this series to a close as we talk about cultivating a grateful heart.", 70 * 60_000);
    for (let at = 70 * 60_000; at <= 71 * 60_000; at += 1_000) t.tick(at);
    expect(titles).toHaveLength(2);
  });
});

// Every sentence the detector would send to the AI, read over 137 sermons (2026-12-15): what a title
// was said with, and what else was caught. The tracker is fed line by line, as the console feeds it.
describe("what goes to the AI (137 sermons read, 2026-12-15)", () => {
  const heard = (lines: string[], before = ""): HeardTitle[] => {
    const titles: HeardTitle[] = [];
    const t = new TitleTracker((h) => titles.push(h));
    if (before) t.heard(before, 0);
    lines.forEach((l, k) => t.heard(l, 1_000 + k * 2_000));
    for (let at = 1_000; at <= 60_000; at += 1_000) t.tick(at);
    return titles;
  };

  it.each([
    [["Now let's quickly move because of time. I want us to", "talk about the misconception", "of power and authority. I've told you practically"]],
    [["So I want us to look at very quickly the", "subject no more lack. And then we take the communion."]],
    [["And that takes me to the next subject matter. Are you a wheat? Are you a chaff?"]],
    [["To teach you about what? Receiving. That's what today's teaching is about."]],
    [["We're going to be talking about dispelling fear. God has not given us the spirit of fear."]],
    [["So I'm talking to you about the Christian attitude. New Testament attitude."]],
    [["And in the morning, we're looking at when God visit. What are the things that happen when he visit?"]],
    [["Tonight we've been asked to consider the topic be ready."]],
    [["Okay, so today's bible study topic is raising Godly children. Raising Godly children."]],
  ])("sends %j", (lines) => {
    expect(heard(lines)).toHaveLength(1);
  });

  it.each([
    [["Let's look at Romans chapter seven verse fifteen. Let's look at KJV."]],
    [["Let's look at slide four. Let's look at slide four."]],
    [["We're going to look at Psalm 30 11-12. Psalm 30 11-12 it says."]],
    [["I call it a little stressing because it's not as if it's at the point of death."]],
    [["We call it fall. Mhmm. We're not surprised when snow started coming."]],
    [["That's what I'm talking about. You enter into the house."]],
    [["We are talking about mindset. If God will partner with you to take territories."]],
    [["They are entitled to stipend from time to time, maybe on a monthly basis."]],
    [["Our theme for November twenty twenty six is the power of seed."]],
    [["Scroll down. Change the title and the description. Scroll down."]],
    [["Next Sunday the topic we will be looking into seed of gratitude. Please, let's take note of that.", "Let's remind others and let's ask them to come early to church."]],
    [["We'll be looking at the topic wheat and chaff. So let's come together. The service starts by eight thirty AM."]],
    [["I want to speak with you about something. Church, never send academicity to my boss before."]],
    [["Tongue titled good God. May you be blessed as we listen in Jesus name."]],
  ])("passes over %j", (lines) => {
    expect(heard(lines)).toHaveLength(0);
  });

  it("a false 'we call it' doesn't stop the real title after it (Pastor Mensa Otabil)", () => {
    const titles = heard(
      ["So I'm going to focus this week and next week uh at addressing that.", "And so I've titled my message", "today conceived by the Holy Spirit. Conceived by the Holy Spirit."],
      "Gold, frankincense and myrrh, we call it gold frankincense and myrrh.",
    );
    expect(titles).toHaveLength(1);
    expect(titles[0]).toMatchObject({ strong: true });
    expect(titles[0].text).toContain("conceived by the Holy Spirit");
  });

  it("a plain cue still listening gives way to a strong one", () => {
    const titles = heard(["The theme of of Christmas is the incarnation, Jesus becoming flesh.", "And so I've titled my message today conceived by the Holy Spirit."]);
    expect(titles.map((t) => t.strong)).toEqual([true]);
  });

  it("'I want to call it' is a clear title only with the sermon named just before", () => {
    expect(findTitleCue("I want to call this as a note of warning.")).toMatchObject({ strong: false });
    expect(findTitleCue("And I want to call it the goodness of God that comes when you follow him.", "And today, my sermon just changed right now.")).toMatchObject({ strong: true });
  });

  it("'Today's sermon is that…' isn't a title", () => {
    expect(heard(["The point of today's sermon is that everyone should have a relationship with Christ."])).toHaveLength(0);
  });
});

describe("ten new sermons (2026-12-15)", () => {
  it("a cue that names the sermon is clear, whatever was said just before (Phaneroo)", () => {
    expect(findTitleCue("Ask your neighbor, why aren't you in the choir? So today I want to preach a sermon entitled Be Still and Know He is God.")).toMatchObject({ strong: true });
  });
  it("'the message is very…' isn't a title", () => {
    const titles: HeardTitle[] = [];
    const t = new TitleTracker((h) => titles.push(h));
    t.heard("The message is very I cannot remember. You see, because when you are telling the truth.", 0);
    for (let at = 1_000; at <= 30_000; at += 1_000) t.tick(at);
    expect(titles).toHaveLength(0);
  });
});

describe("titles said another way (2026-12-20)", () => {
  const titled = (lines: string[]) => {
    const got: string[] = [];
    const t = new TitleTracker((h) => got.push(h.text));
    lines.forEach((l, i) => t.heard(l, i * 3000));
    for (let k = 0; k < 60; k++) t.tick(lines.length * 3000 + k * 1000);
    return got;
  };
  it("a topic that looks like a sentence (City of Christ)", () => {
    const got = titled(["And ehm, in the line of Christmas, I just wanted to encourage us", "with a topic that looks like a sentence.", "It is God always sorry, God is always for us.", "Not against us."]);
    expect(got).toHaveLength(1);
    expect(got[0]).toContain("God is always for us");
  });
  it("what do I call the topic? (City of Christ)", () => {
    const got = titled(["I'm linking star and glory now.", "Remember, what do I call the topic?", "Your star and your destiny. Your star and your destiny. So"]);
    expect(got).toHaveLength(1);
    expect(got[0]).toContain("Your star and your destiny");
  });
  it("the theme of the carol service (New Heritage)", () => {
    const got = titled(["Please take your seat in God's presence", "The theme of the carol service is", "the redeemer has come.", "And the redeemer came to ransom us from sin."]);
    expect(got).toHaveLength(1);
    expect(got[0]).toContain("the redeemer has come");
  });
});


// City of Christ and Hope Nation, 2026-12-31.
it.each([
  ["the title that God gave us for this crossover is a shift.", true],
  ["the message the Lord gave me for today is the open door", true],
  ["This is what I brought for us today. God wants you to step into the best of God.", false],
])("hears the crossover title: %s", (text, strong) => {
  expect(findTitleCue(text)).toMatchObject({ strong });
});
