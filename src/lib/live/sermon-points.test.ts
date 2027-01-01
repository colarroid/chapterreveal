import { describe, expect, it } from "vitest";
import { asHeard, calledToPray, cutShort, findCue, saidAfterIs, withoutLeadIn, POINT_MAX_MS, POINT_WINDOW_MS, PointTracker, pointWords, RESTART_MS, type HeardPoint } from "./sermon-points";

const cue = (text: string, series: string | null = null) => {
  const c = findCue(text, series);
  return c ? `${c.series} ${c.number}` : "none";
};

describe("findCue", () => {
  it("hears a numbered point however it's said", () => {
    expect(cue("Pillar number one, the world's pattern.")).toBe("pillar 1");
    expect(cue("of the warning about two masters. Pillar number two, oh God.")).toBe("pillar 2");
    expect(cue("My third point is this")).toBe("point 3");
    expect(cue("Principle 4: give first")).toBe("principle 4");
  });

  it("takes the last one in a sentence, for a preacher correcting himself", () => {
    expect(cue("Pillar number five. No, pillar number four.")).toBe("pillar 4");
  });

  it("hears 'the fifth is' only once a series has started", () => {
    expect(cue("The fifth is the renewed mind")).toBe("none");
    expect(cue("The fifth is the renewed mind", "pillar")).toBe("pillar 5");
  });

  it("hears the other ways preachers number points", () => {
    expect(cue("Number one: faith comes by hearing.")).toBe("point 1");
    expect(cue("Amen. Number two, we must pray.")).toBe("point 2");
    expect(cue("Firstly, God is faithful.")).toBe("point 1");
    expect(cue("Secondly, he never fails.")).toBe("point 2");
    expect(cue("The second thing I want you to see is grace")).toBe("point 2");
    expect(cue("Key number three: obedience.")).toBe("key 3");
    expect(cue("Lesson one, wait on the Lord.")).toBe("lesson 1");
    expect(cue("The first nugget is this")).toBe("nugget 1");
  });

  it("keeps plain words inside a series numbered with another word", () => {
    expect(cue("The first thing you need to know is that your father knows", "pillar")).toBe("none");
    expect(cue("The second thing you need to know is grace", "point")).toBe("point 2");
  });

  it("hears 'finally' as the point after the last one, once a series has started", () => {
    expect(cue("Finally, my brethren, be strong.")).toBe("none");
    expect(findCue("Finally, give yourself to prayer.", "point", 3)?.number).toBe(4);
  });

  it("leaves scripture and asides alone", () => {
    expect(cue("Turn with me to Mark one verse fifteen")).toBe("none");
    expect(cue("Revelation one, verse five")).toBe("none");
    expect(cue("Which is characteristic number one, good.")).toBe("none");
    expect(cue("an economy that number one, your father knows")).toBe("none");
    expect(cue("At this point one of them stood up")).toBe("none");
    expect(cue("That is the key, two things matter")).toBe("none");
  });
});

describe("PointTracker on a real sermon", () => {
  // Hope Nation, 8 November 2026: the finished sentences around each pillar, a few seconds apart.
  const SERMON: [number, string][] = [
    [0, "He said you will learn the will of God. Which is characteristic number one, good."],
    [3, "When you say your God is good, it's because he does good things."],
    [100, "Pillar number one, the world's pattern."],
    [103, "Money as master. Write it down."],
    [105, "Pillar number one, the world's pattern, money as master. I'm going to be rushing very fast."],
    [110, "Now this is going from Matthew six twenty four. The world's pattern, Monday as master."],
    [200, "of the warning about two masters. Pillar number two, oh God."],
    [202, "Transformation starts with God's mercy, not will power. Now the Bible says, if you go back to Romans twelve, it says let God."],
    [215, "A lot of times, we want to transform ourselves."],
    [300, "Pillar number three,"],
    [301, "the renewed man on matters of provision. I'm going to rush verify."],
    [306, "The first thing you need to know on matters of provision is that your Lord knows, your father knows."],
    [400, "Pillar number five."],
    [402, "No, pillar number four."],
    [403, "The renewed man on priority. Now we start to see here that what actually makes our mind renewed is a realignment of priority."],
    [420, "the economy that you operate in is an economy that number one, your father knows that you need money."],
    [500, "The fifth is the renewed mind"],
    [502, "On ability. And what is ability? Ability is gift. Now every gift is given by grace."],
    [520, "account numbers for a reason. The first one is for your tithe offering."],
    [530, "The other one is for the hope fund."],
  ];

  it("finds the five pillars once each, in order, and nothing else", () => {
    const found: HeardPoint[] = [];
    const tracker = new PointTracker((p) => found.push(p));
    // The clock runs on between sentences, as it does in a service.
    let clock = 0;
    for (const [s, text] of SERMON) {
      for (; clock < s * 1000; clock += 1000) tracker.tick(clock);
      tracker.heard(text, s * 1000);
    }
    tracker.tick(clock + POINT_WINDOW_MS);
    expect(found.map((p) => p.label)).toEqual(["Pillar 1", "Pillar 2", "Pillar 3", "Pillar 4", "Pillar 5"]);
    expect(found[0].text).toContain("Money as master");
    expect(found[2].text).toContain("matters of provision");
    expect(found[3].text).toContain("on priority");
    expect(found[4].text).toContain("On ability");
  });

  it("waits for the point's words before asking for a title", () => {
    const found: HeardPoint[] = [];
    const tracker = new PointTracker((p) => found.push(p));
    tracker.heard("Pillar number three,", 0);
    expect(found).toEqual([]);
    tracker.heard("the renewed man on matters of provision.", 1000);
    tracker.tick(POINT_WINDOW_MS - 1);
    expect(found).toEqual([]);
    tracker.tick(POINT_WINDOW_MS);
    expect(found.map((p) => p.text)).toEqual(["Pillar number three, the renewed man on matters of provision."]);
  });

  it("takes a point back when the preacher corrects it after it went", () => {
    const found: string[] = [];
    const taken: string[] = [];
    const tracker = new PointTracker((p) => found.push(p.label), (l) => taken.push(l));
    tracker.heard("Pillar number five, the renewed man on priority and everything that goes with it.", 0);
    tracker.tick(POINT_WINDOW_MS);
    tracker.heard("No, pillar number four. The renewed man on priority.", POINT_WINDOW_MS + 2000);
    tracker.tick(2 * POINT_WINDOW_MS + 2000);
    tracker.heard("The fifth is the renewed mind on ability.", 600_000);
    tracker.tick(600_000 + POINT_WINDOW_MS);
    expect(found).toEqual(["Pillar 5", "Pillar 4", "Pillar 5"]);
    expect(taken).toEqual(["Pillar 5"]);
  });

  it("starts afresh for a new service", () => {
    const found: HeardPoint[] = [];
    const tracker = new PointTracker((p) => found.push(p));
    tracker.heard("Point number one, faith.", 0);
    tracker.tick(POINT_WINDOW_MS);
    tracker.reset();
    tracker.heard("Point number one, hope.", 100_000);
    tracker.tick(100_000 + POINT_WINDOW_MS);
    expect(found.map((p) => p.label)).toEqual(["Point 1", "Point 1"]);
  });
});

// Grace Assembly, 9 November 2026: a point said slowly, in pieces, over eleven seconds.
describe("a point said slowly", () => {
  const heard: HeardPoint[] = [];
  const run = (lines: [number, string][]) => {
    const t = new PointTracker((p) => heard.push(p));
    for (const [at, text] of lines) {
      t.heard(text, at);
      t.tick(at + 500);
    }
    for (let at = lines[lines.length - 1][0]; at < lines[0][0] + 30_000; at += 1000) t.tick(at);
  };

  it("waits for the sentence to end before asking for a title", () => {
    heard.length = 0;
    run([
      [0, "So the third point"],
      [4_800, "says, you should"],
      [7_800, "one tenth of your"],
      [10_100, "earnings as offering to God."],
      [11_500, "Alright."],
    ]);
    expect(heard.map((p) => p.label)).toEqual(["Point 3"]);
    expect(heard[0].text).toContain("earnings as offering to God.");
  });

  it("still goes once the longest wait has passed, finished or not", () => {
    heard.length = 0;
    const t = new PointTracker((p) => heard.push(p));
    t.heard("So the third point", 0);
    t.heard("says, you should", 4_000);
    for (let at = 4_000; at < POINT_MAX_MS - 1000; at += 1000) t.tick(at);
    expect(heard).toEqual([]);
    t.tick(POINT_MAX_MS);
    expect(heard.map((p) => p.label)).toEqual(["Point 3"]);
  });

  it("goes after the usual window when the point's sentence has ended", () => {
    heard.length = 0;
    const t = new PointTracker((p) => heard.push(p));
    t.heard("So the second point is", 0);
    t.heard("thou shall not kill.", 3_000);
    t.tick(POINT_WINDOW_MS);
    expect(heard.map((p) => p.label)).toEqual(["Point 2"]);
  });
});

describe("a point said mid-sentence (Grace Assembly, 2026-11-13)", () => {
  // "...to the lord. Alright? Now the second point is God's mercies and new
  // every morning..." The AI gave no title and the point vanished: the end of
  // the sentence before went with it, and nothing was kept to show instead.
  it("starts what the AI reads at the signpost, and keeps the point as said", () => {
    const found: HeardPoint[] = [];
    const tracker = new PointTracker((p) => found.push(p));
    tracker.heard("to the lord. Alright? Now the second point", 0);
    tracker.heard("is God's mercies and new every morning, so each day gives us a fresh reason be thankful.", 3000);
    tracker.tick(POINT_WINDOW_MS + 3000);
    expect(found.map((p) => p.label)).toEqual(["Point 2"]);
    expect(found[0].text.startsWith("Now the second point")).toBe(true);
    expect(pointWords(found[0].said)).toBe("God's mercies and new every morning, so each day gives us a fresh reason be thankful");
  });

  it("shows the point's first sentence, without a leading is, at most 20 words", () => {
    expect(pointWords("is put your pens orderly. Alright? So it means")).toBe("Put your pens orderly");
    expect(pointWords(", the world's pattern.")).toBe("The world's pattern");
    expect(pointWords("isaiah forty is the key")).toBe("Isaiah forty is the key");
    // Hope Nation, 2026-11-15: without the lead-in.
    expect(pointWords("you need to know is that the mind is the leader or the foreigner of all your actions.")).toBe("The mind is the leader or the foreigner of all your actions");
    expect(pointWords(Array.from({ length: 30 }, (_, i) => `w${i}`).join(" ")).split(" ")).toHaveLength(20);
  });
});

describe("a second set of points in the same service (Grace Assembly, 2026-11-13)", () => {
  const run = (gapMs: number) => {
    const found: string[] = [];
    let restarts = 0;
    const tracker = new PointTracker((p) => found.push(`${p.label}: ${pointWords(p.said)}`), undefined, () => restarts++);
    let t = 0;
    const say = (text: string) => {
      tracker.heard(text, t);
      t += 2000;
      tracker.tick(t);
    };
    say("So the first point is put your pens orderly.");
    t += POINT_WINDOW_MS;
    tracker.tick(t);
    say("So the second point is your body cream is to be stored in a cool place.");
    t += POINT_WINDOW_MS;
    tracker.tick(t);
    t += gapMs;
    say("So the first point is we are called to give thanks in everything.");
    t += POINT_WINDOW_MS;
    tracker.tick(t);
    say("Now the second point is God's mercies are new every morning.");
    t += POINT_WINDOW_MS;
    tracker.tick(t);
    return { found, restarts };
  };

  it("starts the numbering again when the first point comes round minutes later", () => {
    const { found, restarts } = run(RESTART_MS + 60_000);
    expect(restarts).toBe(1);
    expect(found).toEqual([
      "Point 1: Put your pens orderly",
      "Point 2: Your body cream is to be stored in a cool place",
      "Point 1: We are called to give thanks in everything",
      "Point 2: God's mercies are new every morning",
    ]);
  });

  it("doesn't restart for the first point said again soon after", () => {
    const { found, restarts } = run(30_000);
    expect(restarts).toBe(0);
    expect(found).toHaveLength(2);
  });
});

describe("Hope Nation, 2026-11-15: two points, prayer and the offering", () => {
  // The finished sentences around each, seconds into the sermon.
  const SERMON: [number, string][] = [
    [0, "I want us to pay attention to certain words that Paul used."],
    [2, "Number one, strongholds."],
    [4, "Stronghold is a fortress like a fortified place. If you've watched"],
    [300, "When the Lord said that he has given me a sound mind,"],
    [302, "The second one, imaginations and arguments."],
    [304, "The NIV describes that as arguments and pretensions."],
    [1960, "You will say it so much that when it comes, the first thing in your mind"],
    [1965, "is not what it says, but it is what the word says over it."],
    [2300, "the account numbers on the screen. The first account number is for your tithe and our offerings."],
    [2302, "The second is for our hope fund which attends to our welfare."],
    [2304, "And the third is for the building projects. Hallelujah."],
  ];

  it("finds both points, and nothing in the prayer or the offering", () => {
    const found: HeardPoint[] = [];
    let restarts = 0;
    const tracker = new PointTracker((p) => found.push(p), undefined, () => restarts++);
    let clock = 0;
    for (const [s, text] of SERMON) {
      for (; clock < s * 1000; clock += 1000) tracker.tick(clock);
      tracker.heard(text, s * 1000);
    }
    for (let k = 0; k < 30; k++) tracker.tick(clock + k * 1000);
    expect(found.map((p) => p.label)).toEqual(["Point 1", "Point 2"]);
    expect(found[1].text).toContain("imaginations and arguments");
    expect(restarts).toBe(0);
  });

  it("hears 'the second one' only as the next point", () => {
    expect(findCue("The second one, imaginations and arguments.", "point", 1)?.number).toBe(2);
    expect(findCue("The second one is mine", null, 0)).toBeNull();
    // A plain "first" comes back only as a weak cue: the tracker keeps it until a "second" follows.
    expect(findCue("The first thing in your mind", "point", 2)?.strong).toBe(false);
    // A story, not a signpost (Harvesting Faith, 2026-11-15).
    expect(findCue("And before you know it, the second one jumped inside.", "point", 1)).toBeNull();
  });
});

/** A whole service, a line every few seconds, minutes given as [minute, text]. */
function service(lines: [number, string][]) {
  const heard: HeardPoint[] = [];
  const t = new PointTracker((p) => heard.push(p));
  let last = 0;
  for (const [min, text] of lines) {
    const at = min * 60_000;
    for (let x = last + 1000; x < at; x += 1000) t.tick(x);
    t.heard(text, at);
    last = at;
  }
  for (let x = last + 1000; x < last + 30_000; x += 1000) t.tick(x);
  return heard;
}
const shown = (h: HeardPoint[]) => h.map((p) => `${p.label}${p.strong ? "" : "?"}${p.restart ? " (new set)" : ""}`);

describe("every service so far, replayed (2026-11-16)", () => {
  it("never takes a number with a decimal point for a point", () => {
    expect(cue("Zero point three seconds. Okay.")).toBe("none");
    expect(cue("The other is fable five point two.")).toBe("none");
    expect(cue("So three three point eight is for read app.")).toBe("none");
    expect(cue("It's version point zero point four two.")).toBe("none");
  });

  it("needs a signpost, not just an ordinal next to a noun", () => {
    expect(cue("before they start taking first steps")).toBe("none");
    expect(cue("We are first thing at the seams")).toBe("none");
    expect(cue("First first first thing you have to understand, receiving is not passive.")).toBe("point 1");
  });

  it("counts a key point as a point, not a key", () => {
    expect(cue("So the second key point is your cream")).toBe("point 2");
  });

  it("hears a plain phrase and 'secondly' only as the next point", () => {
    expect(findCue("Secondly, that day I get home.", "point", 3)).toBeNull();
    expect(findCue("Secondly, he never fails.", "point", 1)?.number).toBe(2);
  });

  it("doesn't make a second point of the same point said under another word", () => {
    const h = service([
      [10, "Number one, we stand in the gap because God looks for a man."],
      [10.6, "Number two, why must we stand in the gap? Because somebody is vulnerable."],
      [11.7, "So ah, second reason why we must stand in the gap, because somebody's vulnerable."],
      [17.6, "Number three, is that prayer must sometimes be led by the spirit."],
    ]);
    expect(shown(h)).toEqual(["Point 1", "Point 2", "Point 3"]);
  });

  it("doesn't start over for 'Number one…' said again and again in one sermon (Habitat, 2026-11-15)", () => {
    const h = service([
      [20, "Number one, James four verse seven. Submit yourselves therefore to God."],
      [30.8, "Number one way you cannot exercise authority is through power."],
      [38.2, "It's dangerous. Number one thing is you will live below your spiritual capacity."],
      [56.9, "Firstly, for giving us your begotten son. Thank you for the sacrifice."],
    ]);
    expect(shown(h)).toEqual(["Point 1"]);
  });

  it("starts over for 'Number one' after an introduction's 'first thing' (Hope Nation, 2026-11-15)", () => {
    const h = service([
      [90.2, "The first thing you need to know is that the mind is the leader or the forerunner."],
      [102.7, "Number one, strongholds. Stronghold is a fortress like a fortified place."],
      [107.6, "The second one, imaginations and arguments. The NIV describes that as arguments."],
    ]);
    expect(shown(h)).toEqual(["Point 1?", "Point 1 (new set)", "Point 2?"]);
  });

  it("finds a second talk's points when its first is a plain 'first thing' (Grace Assembly, 2026-11-13)", () => {
    const h = service([
      [8.7, "So the first point is waiting on God is active. Alright?"],
      [9.1, "So, the second point that I'm going to make would show us exactly what to do."],
      [9.4, "And then the third point is being still doesn't mean doing nothing."],
      [9.8, "So point number four is what we keep sowing in the waiting season."],
      [23.4, "So today, I'm going to be giving you three points"],
      [23.7, "So the first thing you need to know is we are called to give thanks in all things."],
      [24.1, "go to the second point"],
      [24.2, "The second point is God's mercy anew in every morning."],
      [24.5, "Alright. So the third point is thanksgiving is how we come into his presence."],
    ]);
    expect(shown(h)).toEqual(["Point 1", "Point 2", "Point 3", "Point 4", "Point 1? (new set)", "Point 2", "Point 3"]);
  });

  it("lets a kept 'first' go when no second follows (prayer, minutes after the points)", () => {
    const h = service([
      [10, "Number one, faith. Faith comes by hearing."],
      [12, "Number two, love. Love never fails."],
      [30, "Father, the first thing in our hearts today is thanks to you."],
      [40, "Amen. You may be seated."],
    ]);
    expect(shown(h)).toEqual(["Point 1", "Point 2"]);
  });
});

describe("asHeard: a title goes up by itself only in the words heard", () => {
  it("accepts the preacher's words, with endings and small words", () => {
    expect(asHeard("Strongholds are fortified places", "Number one, strongholds. Stronghold is a fortress like a fortified place.")).toBe(true);
    expect(asHeard("God's mercy is new every morning", "The second point is God's mercy anew in every morning, new every morning.")).toBe(true);
  });
  it("refuses a word the AI put in (Hope Nation, 2026-11-15)", () => {
    const heard = "The first thing you need to know is that the mind is the leader or the foreigner of the man.";
    expect(asHeard("The mind is the forerunner of the man", heard)).toBe(false);
    expect(asHeard("The mind is the leader of the man", heard)).toBe(true);
  });
});

describe("a new set whose second comes quickly", () => {
  it("keeps the first even when the second follows within seconds", () => {
    const h = service([
      [5, "Number one, faith. Faith comes by hearing."],
      [6, "Number two, love. Love never fails."],
      [20, "The first thing you need to know is we are called to give thanks."],
      [20.05, "The second point is God's mercy is new every morning."],
    ]);
    expect(shown(h)).toEqual(["Point 1", "Point 2", "Point 1? (new set)", "Point 2"]);
  });
});

describe("the misses from the second replay (2026-11-16)", () => {
  it("hears 'Then number three' as the next point (Habitat, 2026-11-08)", () => {
    const h = service([
      [9, "Number one, we stand in the gap because God looks for a man."],
      [10.46, "In the gap. Number two, why must we stand in the gap? Because somebody else"],
      [10.49, "for your ability may be our responsibility."],
      [13.39, "Then number three, because prayer must"],
      [13.42, "sometimes lead to action."],
    ]);
    expect(shown(h)).toEqual(["Point 1", "Point 2", "Point 3?"]);
    // Out of order, a lead-in number is just talk.
    expect(findCue("So number five, you know what I mean", "point", 2)).toBeNull();
  });

  it("hears a list that starts 'The first one is…' (Habitat, 2026-11-01)", () => {
    const h = service([
      [2, "The first one is putting Jesus first."],
      [4.7, "The second one which we talked about is prayer."],
      [12, "and the third one, giving."],
    ]);
    expect(shown(h)).toEqual(["Point 1?", "Point 2?", "Point 3?"]);
  });

  it("never for the offering's account numbers", () => {
    expect(service([[200.8, "We have three account numbers for a reason. The first one is for your tithe and offering."]])).toEqual([]);
  });
});

describe("a run-through of the points in one breath", () => {
  it("marks the first point as an overview (Habitat, 2026-11-01)", () => {
    const h = service([
      [2, "The first one is putting Jesus first. Second one is carrying your cross and the last one is ready to sacrifice sacrifice."],
      [2.05, "Putting Jesus first. If you if you look at the book Philippians three:seven-eight"],
    ]);
    expect(h.map((p) => [p.label, !!p.overview])).toEqual([["Point 1", true]]);
  });
  it("hears 'Number one… Number two…' in one breath the same way", () => {
    const h = service([[5, "Number one, faith. Number two, hope. Number three, love. Let's start with faith."]]);
    expect(h[0].overview).toBe(true);
  });
  it("leaves an ordinary first point alone", () => {
    const h = service([[5, "Number one, faith comes by hearing. Faith is the substance of things hoped for, the evidence of things not seen."]]);
    expect(h[0].overview).toBeUndefined();
  });
});

describe("withoutLeadIn: a title is the point, not how it was introduced", () => {
  it("drops 'The first thing you need to know is that' (Hope Nation, 2026-11-15)", () => {
    expect(withoutLeadIn("The first thing you need to know is that the mind is the leader or the forerunner of all your actions")).toBe(
      "The mind is the leader or the forerunner of all your actions",
    );
    expect(withoutLeadIn("The second thing you need to know: money is a servant")).toBe("Money is a servant");
    expect(withoutLeadIn("You need to understand that grace is enough")).toBe("Grace is enough");
    expect(withoutLeadIn("The first one is putting Jesus first")).toBe("Putting Jesus first");
  });
  it("leaves a title that is already the point alone", () => {
    expect(withoutLeadIn("Putting Jesus first")).toBe("Putting Jesus first");
    expect(withoutLeadIn("The mind is the forerunner of your actions")).toBe("The mind is the forerunner of your actions");
    expect(withoutLeadIn("That day changed everything")).toBe("That day changed everything");
    expect(withoutLeadIn("Is God for us")).toBe("Is God for us");
    expect(withoutLeadIn("The first thing")).toBe("The first thing");
  });
});

describe("counting up in one sentence, once a point is done", () => {
  it("takes point two, not the done point one", () => {
    expect(findCue("That was number one. Number two, hope. Hope never fails.", "point", 1)?.number).toBe(2);
    expect(findCue("Number one, faith. Number two, hope.", "point", 1)?.number).toBe(2);
  });
});

// The Hope Nation Church, 2026-11-29: five points. "o point five billion" in
// a story came out as Point 5, "take the first step" made "Number four" Step
// 4, and "The last one is…" (point five) wasn't heard as a point.
describe("PointTracker on The Hope Nation Church, 2026-11-29", () => {
  it("hears points one to five, as points", () => {
    const got: string[] = [];
    const t = new PointTracker((p) => got.push(p.label));
    let now = 0;
    const say = (text: string, gap = 4000) => {
      now += gap;
      t.heard(text, now);
      for (let i = 0; i < 30; i++) t.tick(now + i * 1000);
      now += 30_000;
    };
    say("You ready for the five things?");
    say("Number one, the bible says a secure identity.");
    say("Write it down. Number one is secure identity. When you are loved by God, these five marks follow.");
    say("Number two, humility by choice. Now the Bible says in Jesus, he humbled himself.");
    say("they have left millions oh, now you are hearing o point five billion. They they want to enter that billion by all means.");
    say("Number three, obedience to the father. Bible says, he humbled himself in obedience.");
    say("without bother. Okay now, spirit has now said, oh yeah, take the first step.");
    say("Because you don't want to take a step of faith.");
    say("Number four, others first. Others first. Part of the mind of Christ is that he puts others first.");
    say("Four, okay, let me just give you the last one. Do you want the last one?");
    say("The last one is, put your eyes on the finish line. Jesus endured the cross for the joy set before him.");
    expect(got).toEqual(["Point 1", "Point 2", "Point 3", "Point 4", "Point 5"]);
  });

  it("'point five billion' is an amount, not a point", () => {
    expect(findCue("now you are hearing o point five billion", "point", 2)).toBeNull();
    expect(findCue("we raised point five million naira", "point", 2)).toBeNull();
  });

  it("'the last one is' is the point after the last", () => {
    expect(findCue("The last one is, put your eyes on the finish line.", "point", 4)).toMatchObject({ series: "point", number: 5 });
    expect(findCue("And my last point is this: pray.", "point", 2)).toMatchObject({ number: 3 });
    expect(findCue("Last but not least, give.", "point", 6)).toMatchObject({ number: 7 });
    // Not before any points.
    expect(findCue("The last one is mine.", null, 0)).toBeNull();
  });

  it("a second 'lastly' after the last point isn't one more", () => {
    const got: string[] = [];
    const t = new PointTracker((p) => got.push(p.label));
    let now = 0;
    for (const line of [
      "Number one, the path of the just is a shining light.",
      "That is the first thing we see. The path of the just shines brighter and brighter.",
      "Number two, it shines more and more unto the perfect day, keep walking in it.",
      "Keep walking in the light and you will not stumble in the dark days ahead.",
      "And lastly, the effect of righteousness is peace and quietness for ever.",
      "Righteousness brings peace. Righteousness brings assurance for ever and ever.",
      "The palm tree flourishes, it is planted in the house of the Lord.",
      "And lastly,",
      "most palm trees live between seventy and one hundred years in good soil.",
      "Depending on the type and the growing condition of the tree in that place.",
    ]) {
      now += 30_000;
      t.heard(line, now);
      t.tick(now);
    }
    t.tick(now + 60_000);
    expect(got).toEqual(["Point 1", "Point 2", "Point 3"]);
  });

  it("lessons after the points, minutes apart, are a new set", () => {
    // The Habitat Church, 2026-11: three points, then "So the first lesson…", "The second lesson" 5½ minutes on.
    const got: string[] = [];
    const t = new PointTracker((p) => got.push(p.label));
    const say = (line: string, at: number) => (t.heard(line, at), t.tick(at));
    say("Number one, putting Jesus first in everything that you do.", 0);
    say("Number two, carrying your cross daily and following him.", 60_000);
    say("Number three, ready to sacrifice for the sake of the gospel.", 120_000);
    say("Are you ready to sacrifice? Are you ready to give it up for him?", 150_000);
    say("So the first lesson is you have to sit down and have a plan for your life.", 300_000);
    say("Sit down first and count the cost, do your survey, see your architect.", 330_000);
    say("Praise God. The second lesson is understanding the sacrifice we must make.", 300_000 + 337_000);
    say("Christian living involves discipline, sacrifice and perseverance every day.", 300_000 + 360_000);
    t.tick(300_000 + 420_000);
    // (Points 1 and 2, too short here to be titled, aside.)
    expect(got.slice(-3)).toEqual(["Point 3", "Lesson 1", "Lesson 2"]);
  });

  it("Joshua Selman's five seasons: scriptures, what it is not, a recap, sub-points and prayer points aren't points (2026-11)", () => {
    const got: string[] = [];
    const t = new PointTracker((p) => got.push(p.label));
    let at = 0;
    // As the console: the tracker ticks every second, so a point heard closes before the next line.
    const say = (line: string, secs = 6) => {
      at += secs * 1000;
      t.tick(at - 1);
      t.heard(line, at);
      t.tick(at);
    };
    say("Let me show you two scriptures.");
    say("Number one is found in Luke chapter 5 and verse 5.");
    say("And Simon answering said unto him, Master, we have toiled all the night and have caught nothing.", 20);
    say("Let me tell you what prophetic instructions are not.", 30);
    say("Number one, it is not manipulating people to gratify self.");
    say("There are five prophetic seasons that have been open to the body of Christ right now.", 120);
    say("I want you to write them down.");
    say("Number one,");
    say("the first prophetic season that is opening up to us right now is a season of the harvest.");
    say("It's not a seed growing, it's a harvest ready to be sickled into the fold.", 60);
    say("Are you ready for number two?", 20);
    say("The second season the Lord revealed to me is called the season of abundance of grace.");
    say("You will see men carry weighty graces, weighty possibilities.", 30);
    say("Number three.", 120);
    say("What is the third prophetic season that is being opened to the church?");
    say("The season of the fulfillment of ancient prophecies.", 30);
    say("Number one, I said the season of the harvest.", 300);
    say("Number four, are you ready?", 20);
    say("The fourth season that is been open to the body of Christ now is a season of intense spiritual warfare.");
    say("Number five.", 300);
    say("The fifth prophetic season that is before the church is a season of rewards.");
    say("When God increases a man, there are three things that happens to that man.", 200);
    say("Number one is a multiplication of grace and unction.");
    say("Number two is an enlargement of your spiritual influence.");
    say("Number three is a committal giving you greater spiritual responsibilities.");
    say("And I've shared with you now that there are five prophetic seasons.", 100);
    say("Number one is the season of the harvest.");
    say("Number two, the season of abundance of grace.");
    say("There are three prayer points I'm going to give you.", 300);
    say("Prayer point number one, you are going to cry for the seeing eye, the hearing ear.");
    t.tick(at + 60_000);
    expect(got).toEqual(["Point 1", "Point 2", "Point 3", "Point 4", "Point 5"]);
  });

  it("not a point: a question asked before the number, a welcome, a statement in a story", () => {
    const got: string[] = [];
    const t = new PointTracker((p) => got.push(p.label));
    let at = 0;
    for (const line of [
      "What is the first thing that will happen when the heaven open?",
      "I think the first thing I want to do and for those of you watching online, thank you very much for joining us.",
      "I was singing, shouting and praising. That's the first step.",
    ]) {
      at += 20_000;
      t.heard(line, at);
      t.tick(at);
    }
    t.tick(at + 60_000);
    expect(got).toEqual([]);
  });

  it("passes on how the list was announced and the question a point answers, for its title", () => {
    const got: HeardPoint[] = [];
    const t = new PointTracker((p) => got.push(p));
    let at = 0;
    for (const line of [
      "There are five prophetic seasons that have been open to the body of Christ right now.",
      "So, why is Thanksgiving important?",
      "Number one, thanksgiving is our spiritual defense system. Keep your heart with all diligence.",
    ]) {
      at += 5_000;
      t.heard(line, at);
      t.tick(at);
    }
    t.tick(at + 60_000);
    expect(got[0].announced).toBe("There are five prophetic seasons that have been open to the body of Christ right now.");
    expect(got[0].question).toBe("So, why is Thanksgiving important?");
  });

  it("with the sermon's context: prayer items, dates, counting, a statement in a story (2026-11-29, development sermons)", () => {
    const got: string[] = [];
    const t = new PointTracker((p) => got.push(p.label));
    let at = 0;
    const say = (line: string, ctx: { praying?: boolean; story?: boolean; closed?: boolean } = {}, secs = 20) => {
      at += secs * 1000;
      t.tick(at - 1);
      t.heard(line, at, ctx);
      t.tick(at);
    };
    // Interceding in the signpost's own sentence (Mensa Otabil).
    say("Firstly church, we want to intercede for members of our church and ask God to heal the sick.");
    // A fast announced with its date (Godman Akinlabi).
    say("The first phase begins on the 7th of December 2026 and runs for 7 days.");
    // After the close, a numbered item that prays (E.A. Adeboye).
    say("Number one, you want to thank the Almighty God for keeping you alive.", { closed: true });
    say("Number two,", { closed: true });
    say("Father, I am ready, let my joy begin.", { closed: true }, 5);
    // Counting the congregation forward.
    say("Number one,", { closed: true });
    say("two, three, four, five", { closed: true }, 3);
    // Thanksgiving items while praying: "thank him", "glorify him" (City of Christ Arepo, 2026-12-09).
    say("Number three, thank him because he answers prayer.", { praying: true });
    say("Glorify him for his goodness.", { praying: true }, 5);
    // A statement in a story, a word between.
    say("because that is always the first step.", { story: true });
    t.tick(at + 60_000);
    expect(got).toEqual([]);
    // And a real point after all that still comes.
    say("Number one, the pit is not the end of the story. God has a plan for you.", {}, 120);
    t.tick(at + 60_000);
    expect(got).toEqual(["Point 1"]);
  });

  it("after a list announced, its items in any word: 'So the first part of the parable…', 'The second statement says' (Mensa Otabil)", () => {
    const got: string[] = [];
    const t = new PointTracker((p) => got.push(p.label));
    let at = 0;
    for (const line of [
      "There are four important statements in the parable that I will focus on.",
      "So the first part of the parable, the kingdom of heaven is like a dragnet that is cast into the sea.",
      "The gospel is the net cast to all the world.",
      "The second statement says, it gathered some of every kind.",
      "Everyone hears the gospel, good and bad.",
    ]) {
      at += 30_000;
      t.tick(at - 1);
      t.heard(line, at);
      t.tick(at);
    }
    t.tick(at + 60_000);
    expect(got).toEqual(["Point 1", "Point 2"]);
  });
});


// The sermons of 2026-12-01: a second list straight after "finally", and "your first point".
describe("a second list, and the ways it's numbered", () => {
  const points = (lines: [number, string][]) => {
    const found: string[] = [];
    const t = new PointTracker((p) => found.push(`${p.label}${p.restart ? " (new set)" : ""}`));
    lines.forEach(([at, text], i) => {
      t.heard(text, at);
      const next = lines[i + 1]?.[0] ?? at + 60_000;
      for (let n = at + 1000; n < next; n += 1000) t.tick(n);
    });
    return found;
  };
  const s = 1000;

  it("a new list begins straight after the last was closed with 'finally' (Bishop Oyedepo)", () => {
    expect(
      points([
        [0, "Number one, obedience with delight."],
        [60 * s, "Number two, willful obedience."],
        [120 * s, "And finally, obedience at all costs."],
        [195 * s, "Number one, through the fear of God as a lifestyle."],
        [270 * s, "Number two, through a meek spirit."],
      ]),
    ).toEqual(["Point 1", "Point 2", "Point 3", "Point 1 (new set)", "Point 2"]);
  });

  it("but not a 'number one' minutes into a list that hasn't ended: an aside, kept until a 'second' shows otherwise", () => {
    expect(points([[0, "Number one, obedience with delight."], [60 * s, "Number two, willful obedience."], [120 * s, "Number one, your father knows."]])).toEqual(["Point 1", "Point 2"]);
  });

  it("a point not called a point: 'I'm going to show you the first thing… write it down' (Hope Nation, 2026-12-06)", () => {
    expect(points([[0, "Now I'm going to show you the first thing. Now you want to write it down. Anytime God ask a question, he is not trying to learn, he's trying to make you understand something. Write it down."]])).toEqual(["Point 1"]);
  });

  it("'your first point' (Peter Alabi)", () => {
    expect(cue("So your first point of organizing your life is to organize your spiritual life.")).toBe("point 1");
  });
});

// The Habitat Church, 2026-12-09: points stated plainly after "the first one is" waited as cards.
describe("saidAfterIs", () => {
  it("trusts a title said word for word straight after 'the first one is'", () => {
    expect(saidAfterIs("The fleeting days", "the course of this teaching. So the first one is the fleeting days, that is the briefness of life.")).toBe(true);
    expect(saidAfterIs("The essence of life", "Therefore, the second one is the essence of life. That is why are we here?")).toBe(true);
    expect(saidAfterIs("He gave us opportunities also", "And third and the third one is that he gave us opportunities also.")).toBe(true);
    expect(saidAfterIs("Break up the hard ground", "The first thing we have to do is to break up the hard ground. A hardened heart")).toBe(true);
  });
  it("not a title from anywhere else in what was heard", () => {
    expect(saidAfterIs("Take the first step", "Okay now, spirit has now said, oh yeah, take the first step.")).toBe(false);
    expect(saidAfterIs("The Lord will help us in Jesus' name", "The Lord will help us in Jesus' name. Number four.")).toBe(false);
    expect(saidAfterIs("In the twelve months", "In the twelve months. The first one is in the book of Esther chapter nine")).toBe(false);
    expect(saidAfterIs("Tomorrow morning. submit it", "first thing tomorrow morning. Submit it. So what that tutor is trying")).toBe(false);
  });
});

// Points to the screen sooner: 13 s, median, from the signpost to the screen over 30 days (2026-12-11).
describe("a point's title tried after its first sentence", () => {
  const run = (lines: [string, number][], accept: boolean) => {
    const got: string[] = [];
    const early: string[] = [];
    const t = new PointTracker(
      (p) => got.push(`${p.label}: ${p.said}`),
      undefined,
      undefined,
      undefined,
      undefined,
      (p, ok) => {
        early.push(`${p.label}: ${p.said}`);
        if (accept) expect(ok()).toBe(true);
      },
    );
    for (const [line, at] of lines) {
      t.tick(at - 1);
      t.heard(line, at);
    }
    for (let at = lines.at(-1)![1]; at <= lines.at(-1)![1] + 30_000; at += 500) t.tick(at);
    return { got, early };
  };

  it("offered once the first sentence is said, and not heard out when its title is taken", () => {
    const { got, early } = run([["Number two, you need to set priorities.", 1000], ["If you cannot set priority, you can't maximize time.", 4000]], true);
    expect(early).toEqual(["Point 2: , you need to set priorities."]);
    expect(got).toEqual([]);
  });

  it("heard out as before when the early title isn't taken", () => {
    const { got, early } = run([["Number two, you need to set priorities.", 1000], ["If you cannot set priority, you can't maximize time.", 4000]], false);
    expect(early).toHaveLength(1);
    expect(got).toEqual(["Point 2: , you need to set priorities. If you cannot set priority, you can't maximize time."]);
  });

  it("not after a question, or before the point is said", () => {
    const { early } = run([["Number two, how do you use time?", 1000], ["Number one.", 20_000]], false);
    expect(early).toEqual([]);
  });
});

// "Point one, this is this. Point two, this is also this.": said together, up together (2026-12-11).
describe("points said together", () => {
  it("one after another in the same breath: one group, offered early to nobody", () => {
    const got: { label: string; overview?: boolean; text: string }[] = [];
    const early: string[] = [];
    const t = new PointTracker((p) => got.push({ label: p.label, overview: p.overview, text: p.text }), undefined, undefined, undefined, undefined, (p) => early.push(p.label));
    t.tick(999);
    t.heard("Point one, God is faithful in every season.", 1000);
    t.tick(1500);
    t.heard("Point two, God is good to those who wait.", 2000);
    for (let at = 2000; at <= 30_000; at += 500) t.tick(at);
    expect(early).toEqual([]);
    expect(got).toHaveLength(1);
    expect(got[0].label).toBe("Point 1");
    expect(got[0].overview).toBe(true);
    expect(got[0].text).toContain("God is good to those who wait");
  });

  it("a point taken back ('five. No, point four') is still a correction, not a group", () => {
    const got: string[] = [];
    const t = new PointTracker((p) => got.push(p.label));
    t.heard("Point number five. No, point number four, the renewed mind.", 1000);
    for (let at = 1000; at <= 30_000; at += 500) t.tick(at);
    expect(got).toEqual(["Point 4"]);
  });
});

describe("a statement with the word point", () => {
  it("hears \"That's the first point for today. Living in Christ.\" as point 1", () => {
    const heard: string[] = [];
    const t = new PointTracker((p) => heard.push(p.label));
    let now = 0;
    for (const l of ["That's the first point for today.", "Living in Christ.", "So we are expected as Christians to live in Christ.", "How we moved, how we talked to people."]) {
      now += 2500;
      t.heard(l, now);
    }
    for (let at = now; at < now + 25_000; at += 500) t.tick(at);
    expect(heard).toEqual(["Point 1"]);
  });
});

// Every numbered item the detector would send to the AI, read over 137 sermons (2026-12-15).
describe("what isn't a sermon point (137 sermons read, 2026-12-15)", () => {
  it.each([
    ["Second Timothy chapter one verse seven. It says for God has not given us", "point"],
    ["First John three seven. First John three seven.", "point"],
    ["Take the first step. Mhmm. Yes, sir.", null],
    ["Finally, brethren, whatsoever things are true", "point"],
    ["first thing tomorrow morning. Submit it.", null],
    ["Bewadebe, start us from level one. I don't waste my time.", null],
    ["And you came out with the composite subject as the answer is fifteen point two seven.", null],
  ])("no signpost in %s", (text, series) => {
    expect(findCue(text, series, 1)).toBeNull();
  });

  it.each([
    ["a passage", [[1, "Number one, James four verse seven. James four verse seven. Then I will tell us something about that."]]],
    ["a passage", [[1, "Number five, First Corinthians ten ten. First Corinthians ten ten. Let's see that."]]],
    ["a testimony", [[1, "Firstly I want to thank God for helping me pass my professional exams. I'd written in March."]]],
    ["the media desk", [[1, "Number two song. Copy it to this place. My three song, copy it to this place."]]],
    ["an app", [[1, "Number one, download it. Step two, tap sign and create your free profile. If you already have one, log in."]]],
    ["a decree", [[1, "Number two, whoever that is supposed to remember you for good this month, I commission them to remember you."]]],
    ["a story", [[1, "He comes to God and the first thing God asked him is, what do you have? What do you have?"]]],
    ["a rank", [[1, "Jesus wants to be what? Number one. Number one."]]],
    ["a question", [[1, "The first thing I want to ask you this morning, whose mindset are you carrying?"]]],
  ] as [string, [number, string][]][])("passes over %s", (_kind, lines) => {
    expect(service(lines)).toEqual([]);
  });

  it("numbered announcements, and the sermon's own count after them (Faith Tabernacle, 2026-11-29)", () => {
    const heard = service([
      [30, "Number one, the Shiloh prayer hour commences tomorrow, Wednesday, and takes place at 6 a.m. daily."],
      [30.5, "Number two, good news. Shilo 2026."],
      [31, "Number three, praise the Lord. Covenant hour of prayer continues, Monday to Saturday, in over 600 locations."],
      [31.5, "Number four, be reminded of our free transport operation at major hubs."],
      [60, "Number one, I must start thinking as a commander of angels. I must start thinking as a commander of angels."],
      [61, "Secondly, I must start thinking of the supernatural as my natural lifestyle."],
      [62, "Number three, I must start thinking unlimited possibilities for that is my heritage in redemption."],
    ]);
    expect(shown(heard)).toEqual(["Point 1", "Point 2?", "Point 3"]);
  });

  it("still hears the points of a teaching told as a story (Pastor E.A. Adeboye)", () => {
    const heard = service([
      [12, "The first thing that happened that day was that the Holy Spirit came down. Power came down."],
      [13, "And the second thing that happened was that God, the Father spoke."],
    ]);
    expect(heard.map((p) => p.label)).toEqual(["Point 1", "Point 2"]);
  });
});

describe("a point that only mentions a time, a place or a link", () => {
  it.each([
    "Number two, wake up at 5 a.m. and pray before the day starts. Wake up at 5 a.m.",
    "Number two, transformation takes place in the mind before it shows on the outside.",
    "Number two, there is a link between your faith and your works. A link.",
    "Number two, tap on the anointing of the Holy Spirit. Tap on the anointing.",
  ])("is still a point: %s", (text) => {
    expect(service([[1, "Number one, God is faithful. God is faithful."], [2, text]]).map((p) => p.label)).toEqual(["Point 1", "Point 2"]);
  });
});

// Ten sermons the rules were not tuned on (shared 2026-12-15): the ways they signposted points.
describe("ten new sermons (2026-12-15)", () => {
  it("'the next thing is', 'the third one', 'and then the final thing' (Celebration Church, 2026-12-13)", () => {
    const heard = service([
      [100, "Number one, instructions on sanctification. Come on. Are you listening to me?"],
      [103, "And the next thing is there will be instructions on consecration. Consecration."],
      [112, "And the third one, I know people don't like to talk about it because it's often abused in the church."],
      [119, "And then the final thing you must do after a camp meeting is to thank God for the things you have received."],
    ]);
    expect(heard.map((p) => p.label)).toEqual(["Point 1", "Point 2", "Point 3", "Point 4"]);
  });

  it("'the second weapon is' (Phaneroo, 2026-12-13)", () => {
    const heard = service([
      [86, "And let me talk about some of those weapons. Number one, right? One of the weapons, his name. His name."],
      [102, "The second weapon is worship and praise. Psalms 8:2."],
      [115, "The third is rest. Rest is a weapon. Isaiah 30:15."],
      [118, "And last but not least, the spoken word."],
    ]);
    expect(heard.map((p) => p.label)).toEqual(["Point 1", "Point 2", "Point 3", "Point 4"]);
  });

  it("a second list whose 'number two' is said after its point (Apostle Joshua Selman, 2026-12-13)", () => {
    const heard = service([
      [185, "Number one, let's look at the life of Saul. Saul, the king of Israel, he was trusted with the throne."],
      [196, "Number one, can you be trusted with money and material resources without it destroying you?"],
      [197, "Can you be trusted with access and greatness? That's number two. Can God trust you with access?"],
      [198, "Number three, can you be trusted with fame and influence? Fame and influence."],
    ]);
    expect(heard.map((p) => `${p.label}${p.restart ? " (new set)" : ""}`)).toEqual(["Point 1", "Point 1 (new set)", "Point 3"]);
  });

  it("not 'the last one' asked of a verse, nor 'then lastly' in a run-through", () => {
    const heard = service([
      [1, "Number one, God is faithful. God is faithful."],
      [2, "Please, can you take us to the last verse, please? The last one. I think it's thirty."],
    ]);
    expect(heard.map((p) => p.label)).toEqual(["Point 1"]);
  });
});

describe("a signpost said over two lines (The Habitat Church, 2026-12-16)", () => {
  it("counts 'The' / 'second one is…', so the recap's 'second one' isn't point 2 again and point 3 is heard", () => {
    const heard = service([
      [34.7, "comes out of our mouth. So the first one is our conversation. The"],
      [34.71, "second one is our relationship. Who are we"],
      [34.8, "allowing into our lives, and how do we treat them?"],
      [38.8, "So the first one was our conversation, what comes out of your mouth."],
      [38.81, "And the second one is our relationship, who we allow into our lives."],
      [38.9, "And how we treat them. The third one is our thoughts"],
      [38.91, "patterns what occupies your mind as believers."],
    ]);
    expect(heard.map((p) => p.label)).toEqual(["Point 1", "Point 3"]);
    expect(heard[0].count).toBe(2);
  });
});

describe("points asked as a blank to fill (Hope Nation, 2026-12-20)", () => {
  it("hears 'the first thing … was what?' and 'let's go to the second one'", () => {
    const found: HeardPoint[] = [];
    const tracker = new PointTracker((p) => found.push(p));
    const lines = [
      "So the first thing they said, you shall be called was what?",
      "Wonderful counselor.",
      "Now, when I did my research, I found out that I think King Eaz and somebody helped me fact check",
      "So we see.",
      "The work of a wonderful counselor.",
      "Let's go to the second one because I'm short of time.",
      "What's the second one?",
      "Alright, now the Bible says the second one shall be called what?",
      "The mighty God. Now the wisdom here is that",
    ];
    let clock = 0;
    lines.forEach((text, i) => {
      for (; clock < i * 4000; clock += 1000) tracker.tick(clock);
      tracker.heard(text, i * 4000);
    });
    for (let k = 0; k < 120; k++) tracker.tick(clock + k * 1000);
    expect(found.map((p) => p.label)).toEqual(["Point 1", "Point 2"]);
    expect(found[0].text).toContain("Wonderful counselor");
  });

  it("still leaves a question asked about a point alone", () => {
    const found: HeardPoint[] = [];
    const tracker = new PointTracker((p) => found.push(p));
    tracker.heard("What is the first thing that will happen when the heaven open?", 0);
    for (let k = 1; k < 90; k++) tracker.tick(k * 1000);
    expect(found).toEqual([]);
  });
});

describe("more of 2026-12-20", () => {
  const run = (lines: string[], gap = 3000) => {
    const found: HeardPoint[] = [];
    const tracker = new PointTracker((p) => found.push(p));
    let clock = 0;
    lines.forEach((text, i) => {
      for (; clock < i * gap; clock += 1000) tracker.tick(clock);
      tracker.heard(text, i * gap);
    });
    for (let k = 0; k < 120; k++) tracker.tick(clock + k * 1000);
    return found.map((p) => p.label);
  };
  it("counts 'our second question says' as the series' next (New Heritage)", () => {
    expect(
      run(["So our first lesson says, the promise of Emmanuel.", "God promised a sign to Ahaz and it was fulfilled in Jesus Christ the son of God.", "Thank you, sir. Our second question says, how does Jesus birth", "fulfil the prophecies? Open to Micah chapter five verse two.", "Our third lesson says, question,", "how can believers draw comfort from God's plan?"], 20000),
    ).toEqual(["Lesson 1", "Lesson 2", "Lesson 3"]);
  });
  it("'Number one. That's number two.' is counting (City of Christ)", () => {
    expect(run(["Say it again three time.", "Number one.", "That's number two.", "If you believe it, shout yes.", "Raise up your hand wherever you are."])).toEqual([]);
  });
});


describe("a point that starts with \"do not\"", () => {
  // The owner's test, 2026-12-24: "do" made it look like a question, so its title wasn't asked for early.
  it("is asked for at its first sentence", () => {
    const early: number[] = [];
    let now = 0;
    const t = new PointTracker(() => {}, undefined, undefined, undefined, undefined, () => early.push(now));
    t.heard("I want to make a point. And the first point is", now);
    t.heard("do not walk alone.", (now = 3000));
    for (; now < 6000; now += 1000) t.tick(now);
    expect(early).toEqual([3000]);
  });
});

describe("the services of 2026-12-23 and 25", () => {
  const run = (lines: [at: number, text: string][]) => {
    const found: string[] = [];
    const tracker = new PointTracker((p) => found.push(`${p.label}${p.count ? ` to ${p.number + p.count - 1}` : ""}: ${p.said.replace(/^[\s,]+/, "").split(/[.,]/)[0]}`), undefined, () => found.push("new list"));
    let clock = 0;
    for (const [at, text] of lines) {
      for (; clock < at; clock++) tracker.tick(clock * 1000);
      tracker.heard(text, at * 1000);
    }
    for (let k = 0; k < 60; k++) tracker.tick((clock + k) * 1000);
    return found;
  };
  const FIRST_LIST: [number, string][] = [
    [0, "Number one, gratitude brings us closer to God."],
    [60, "Number two, gratitude helps us recognize God's faithfulness."],
    [120, "Number three, gratitude helps us overcome complaints."],
    [180, "Number four, gratitude builds our faith."],
  ];

  it("hears a number said alone as the next point (Habitat)", () => {
    expect(run([...FIRST_LIST, [260, "Five, gratitude changes our perspective."]]).at(-1)).toBe("Point 5: gratitude changes our perspective");
    // Counting, the end of the sentence before, or not the next: no point.
    for (const text of ["Five, six, seven, eight.", "five, about five thousand men beside women and children.", "Seven, the cow and the bear shall graze."]) expect(run([...FIRST_LIST, [260, text]])).toHaveLength(4);
  });

  it("hears a second list that starts soon after the first (Habitat)", () => {
    expect(
      run([
        ...FIRST_LIST,
        [320, "I'll be talking about what can prevent us from being grateful."],
        [325, "Number one, comparison."],
        [330, "Comparison can prevent us from being grateful."],
        [540, "that means just comparison is a thief of joy. There are two lessons there."],
        [655, "from being grateful. Number two, unmet expectations."],
        [680, "we forget about it. Number three, entitlement."],
        [740, "So the next one, taking blessings for granted."],
      ]).slice(4),
    ).toEqual(["new list", "Point 1: comparison", "Point 2: unmet expectations", "Point 3: entitlement", "Point 4: taking blessings for granted"]);
  });

  it("keeps the list when its first point is only said again", () => {
    expect(run([...FIRST_LIST, [260, "Number one, gratitude brings us closer to God."], [270, "Number two, gratitude helps us recognize God's faithfulness."]])).toHaveLength(4);
  });

  it("hears reminders (New Heritage)", () => {
    expect(
      run([
        [0, "The very first reminder I wanna share with you this morning is that God loves you."],
        [1020, "Another reminder this Christmas is that God is a promise keeper."],
      ]),
    ).toHaveLength(2);
    expect(findCue("Your very first time that you are here", "point", 0)).toBeNull();
  });

  it("leaves a carol service's lessons to be read (Harvesting Faith)", () => {
    expect(
      run([
        [0, "Mister Kole, be ready for lesson one after the choir."],
        [400, "On lesson three, our bible reading will be taken from the book of Isaiah"],
        [800, "The fourth lesson will be taken from the book of Isaiah."],
        [1200, "The fifth lesson for our Carol tonight"],
        [1600, "Lesson six of the bible reading will be taken from Luke chapter two verse one to seven."],
      ]),
    ).toEqual([]);
    expect(run([[0, "Lesson one, obedience brings the blessing of God."]])).toHaveLength(1);
  });
});

describe("points missed on 27 December 2026", () => {
  const points = (lines: [number, string][]) => {
    const out: string[] = [];
    const t = new PointTracker((p) => out.push(`${p.label}${p.count ? ` (${p.count})` : ""}`));
    let now = 0;
    for (const [at, text] of lines) {
      while (now < at) t.tick(++now * 1000);
      t.heard(text, at * 1000);
    }
    for (let i = 0; i < 30; i++) t.tick(++now * 1000);
    return out;
  };
  it("a new 'Number one' after a set in another word is a new set, and its number two is heard (City of Christ)", () => {
    expect(points([
      [1, "Number one, understanding that we need to have is that we are not really celebrating Christmas."],
      [720, "The second reason is to deliver out from our sin."],
      [1360, "How can you avoid her? Number one, if you accept Jesus, you are rejecting hell. You are avoiding hell."],
      [1372, "Amen. Are you listening to me? Number two,"],
      [1376, "if you embrace Jesus as your personal Lord and savior,"],
      [1380, "you avoid any hell. That's number two. Number three,"],
      [1384, "if you reject Jesus, you are heading to hell, that will not be your portion."],
      [1410, "And the next point is that as we are celebrating Jesus in this season, embrace this Jesus."],
    ])).toEqual(["Point 1", "Reason 2", "Point 1", "Point 2 (2)", "Point 4"]);
  });
  it("'the third ways by which…' is the third (Habitat)", () => {
    expect(points([
      [1, "Number one is that you must recognize the value of what you have found."],
      [20, "Number two, you must guard against what can make you lose it."],
      [400, "and ensuring you got it, the third ways by which you can secure that which you have found is develop and sustain what you have found."],
    ])).toEqual(["Point 1", "Point 2", "Point 3"]);
    expect(points([[1, "The third ways of doing it are gone."]])).toEqual([]);
  });
  it("'Finally.' on its own after one point is an exclamation (Sons of God is Zion)", () => {
    expect(points([[1, "Number one is that you must follow him with all your heart."], [60, "Finally. You still marry somebody who loves you in the end."]])).toEqual(["Point 1"]);
  });
});

describe("cutShort", () => {
  it("catches a title that stops where the sentence ran on", () => {
    expect(cutShort("You don't pray in tongues to deal with things", "Number one, you don't pray in tongues to deal with things like to rebuke the enemy and all")).toBe(true);
    expect(cutShort("The danger", "I want to look at the danger of losing what you have found.")).toBe(true);
  });
  it("leaves a whole one: a pause, the end, or said whole another time", () => {
    expect(cutShort("You must finish strong", "The fourth point is that you must finish strong. Do not become complacent.")).toBe(false);
    expect(cutShort("Enlarge your heart", "Number three, Enlarge your heart.")).toBe(false);
    expect(cutShort("Faith", "The first thing is faith that works. Come on say faith. Is faith.")).toBe(false);
    expect(cutShort("Guard your heart", "Number two, you must watch over it.")).toBe(false);
  });
});

describe("calledToPray", () => {
  it("hears the people being called to pray, in the words or just before", () => {
    expect(calledToPray("And the first assurance is of the presence of God. I like you to pray.")).toBe(true);
    expect(calledToPray("The first is of his presence.", "When we go to the second aspect of our prayer")).toBe(true);
  });
  it("isn't a sermon that speaks of praying", () => {
    expect(calledToPray("Lastly, you need to be prayerful.", "Daniel began to pray and fast. So start praying now.")).toBe(false);
    expect(calledToPray("Number three, obedience.", `Let us pray. ${"He was faithful in all things. ".repeat(20)}`)).toBe(false);
  });
});

// The crossover services, 2026-12-31: numbered lists of seven and twelve, each prayed over as it was given.
describe("a list the sermon announced", () => {
  const run = (lines: [number, string, boolean?][]) => {
    const got: string[] = [];
    const t = new PointTracker((h) => got.push(h.label));
    let at = 0;
    for (const [s, text, praying] of lines) {
      for (; at < s * 1000; at += 1000) t.tick(at);
      t.heard(text, at, { praying: !!praying });
    }
    for (let i = 0; i < 40; i++) t.tick((at += 1000));
    return got;
  };
  it("hears twelve, however the numbers are said, prayed over or not", () => {
    expect(
      run([
        [0, "And God gave me twelve pieces that we need to travel with."],
        [30, "So the first piece that you must carry along is the virtue of praise."],
        [180, "The second thing that we are travelling with is the power of God."],
        [360, "I love this number three. You are going to travel with faith."],
        [480, "Number four. You are going to say, Lord, I want to travel with godly prudence.", true],
        [600, "For number five, you are travelling with a productive mind."],
      ]),
    ).toEqual(["Point 1", "Point 2", "Point 3", "Point 4", "Point 5"]);
  });
  it("going back over them isn't a new set, and the next still goes up", () => {
    expect(
      run([
        [0, "So from this definition, we can have seven dimensions of shift."],
        [20, "Number one, what we call locational shift."],
        [200, "Number two, we have what we call positional shift."],
        [400, "Number three. They experienced situational shift."],
        [520, "Number one is location action."],
        [524, "Number two, who can remind me?"],
        [530, "Okay. Number four now. They have directional shift."],
      ]),
    ).toEqual(["Point 1", "Point 2", "Point 3", "Point 4"]);
  });
  it("people sorted into groups in a story aren't the sermon's points", () => {
    expect(
      run([
        [0, "Number one, what we call locational shift. Write it down."],
        [60, "People are categorized into three groups. Those who are comfortable."],
        [66, "Number two, those who are averagely comfortable."],
        [240, "Number two, we have what we call positional shift."],
      ]),
    ).toEqual(["Point 1", "Point 2"]);
  });
});
