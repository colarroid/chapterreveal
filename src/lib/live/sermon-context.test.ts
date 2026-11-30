import { describe, expect, it } from "vitest";
import { outlineText, pointHeardAt, scripturesBetween, scripturesUnder, SermonContext } from "./sermon-context";
import { PointTracker } from "./sermon-points";

const s = (n: number) => n * 1000;
const MATTHEW = 39;
const LUKE = 41;
const JAMES = 58;
const HEBREWS = 57;
const GENESIS = 0;

/** A tracker and the outline together, as the console runs them. */
function sermon() {
  const ctx = new SermonContext();
  const t = new PointTracker(
    (p) => ctx.point({ label: p.label, number: p.number, restart: p.restart }, p.at ?? at),
    (l) => ctx.dismissed(l),
    () => ctx.newSet(at),
    (kind, _n, text) => ctx.side(kind, text, at),
    (labels) => ctx.resume(labels, at),
  );
  let at = 0;
  const say = (text: string, secs = 10, extra: { praying?: boolean } = {}) => {
    at += s(secs);
    t.tick(at - 1);
    const st = ctx.state();
    t.heard(text, at, { praying: extra.praying, story: st.activity === "illustration", closed: st.conclusionAt !== null });
    t.tick(at);
    ctx.heard(text, at);
  };
  const ref = (book: number, chapter: number, verse: number | undefined, label: string, how: "named" | "read" | "quoted" = "named") => ctx.scripture({ book, chapter, verse }, label, how, at);
  const done = () => {
    at += s(60);
    t.tick(at);
  };
  return { ctx, say, ref, done, now: () => at };
}

describe("SermonContext: the sermon as it unfolds", () => {
  it("A to E: a new point, its explanation, a story, a recap, sub-points", () => {
    const x = sermon();
    x.say("Number one, faith requires trust. You cannot please God without trusting him.");
    x.say("Trust means you lean on him when you can't see.", 20);
    x.done();
    // A: a new main point.
    x.say("The second thing I want you to understand is that faith requires obedience.", 120);
    x.say("Obedience is what faith looks like when it walks.", 20);
    // B: explaining it, not a new point.
    x.say("One thing you must understand about obedience is that it requires trust.", 20);
    // C: a story.
    x.say("Let me tell you a story about something that happened to me many years ago.", 20);
    expect(x.ctx.state().activity).toBe("illustration");
    x.say("I was driving to Ibadan and the car stopped.", 10);
    // E: a list inside the point.
    x.say("There are three things that make obedience important.", 60);
    x.say("Number one, it shows love.", 5);
    x.say("Number two, it brings blessing.", 5);
    x.say("Number three, it protects you.", 5);
    x.done();
    // D: back to the first point.
    x.say("Remember what I said earlier about faith requires trust?", 30);
    const st = x.ctx.state();
    expect(st.points.map((p) => p.label)).toEqual(["Point 1", "Point 2"]);
    expect(st.points[1].illustrations).toBe(1);
    expect(st.points[1].subPoints.length).toBe(3);
    expect(st.events.some((e) => e.kind === "recap" || e.kind === "revisit")).toBe(true);
  });

  it("associates scriptures with the point and says why", () => {
    const x = sermon();
    x.say("Number two, faith requires obedience.");
    // Named straight after the point opened: its text (known once the point is heard out).
    x.ref(JAMES, 2, 17, "James 2:17");
    x.say("Faith without works is dead, the Bible says.", 40);
    expect(x.ctx.state().scriptures[0].role).toBe("introduces");
    // Brought in while explaining it.
    expect(x.ref(HEBREWS, 11, 8, "Hebrews 11:8").role).toBe("supports");
    // Read verse by verse.
    x.ref(GENESIS, 12, 1, "Genesis 12:1");
    x.say("Now the Lord had said unto Abram, get thee out of thy country.", 5);
    expect(x.ref(GENESIS, 12, 2, "Genesis 12:2", "quoted").role).toBe("reading");
    // In a story: the story's.
    x.say("I remember when I was in secondary school, my teacher quoted this.", 30);
    expect(x.ref(MATTHEW, 5, 14, "Matthew 5:14", "quoted").role).toBe("illustration");
    const st = x.ctx.state();
    expect(st.scriptures.every((u) => u.point === 0)).toBe(true);
  });

  it("knows a passage preached under an earlier point, come back to", () => {
    const x = sermon();
    x.say("Number one, launch out into the deep.");
    x.ref(LUKE, 5, 4, "Luke 5:4");
    x.done();
    x.say("Number two, obey the word even when it makes no sense.", 300);
    x.ref(JAMES, 1, 22, "James 1:22");
    x.say("We said earlier that Peter obeyed.", 60);
    expect(x.ref(LUKE, 5, 5, "Luke 5:5").role).toBe("revisit");
  });

  it("a passage named turns a story back into teaching (2 Samuel 3:1, Godman Akinlabi)", () => {
    const x = sermon();
    x.say("Some years ago a friend of mine was stuck in his business.");
    expect(x.ctx.state().activity).toBe("illustration");
    expect(x.ref(9, 3, 1, "2 Samuel 3:1").role).not.toBe("illustration");
  });

  it("'to conclude our teaching on the parables' at the start isn't the close (Mensa Otabil)", () => {
    const x = sermon();
    x.say("And that's what we do to conclude our teaching on the parables, the parable of the dragnet.", 600);
    expect(x.ctx.state().conclusionAt).toBeNull();
    x.say("Number one, the dragnet.");
    x.done();
    x.say("So in conclusion, the kingdom gathers every kind.", 300);
    expect(x.ctx.state().conclusionAt).not.toBeNull();
  });

  it("an altar call closes a sermon that numbered no points, and the numbered prayers after it aren't points (E.A. Adeboye)", () => {
    const x = sermon();
    x.say("Welcome to the Holy Ghost service.", 10);
    x.say("God is good, and today he will speak to someone here.", 900);
    x.say("So if you want to give your life to Jesus Christ, come forward now.", 60);
    expect(x.ctx.state().conclusionAt).not.toBeNull();
    for (const [n, words] of [["one", "you want to thank the Almighty God for keeping you alive."], ["two", "you want to say, Father, I am ready."], ["three", "Father, make my progress easy."]]) {
      x.say(`Number ${n},`, 20);
      x.say(words, 5);
    }
    x.done();
    expect(x.ctx.state().points).toEqual([]);
  });

  it("an altar call midway doesn't end the sermon when its count goes on", () => {
    const x = sermon();
    x.say("Welcome, church. God is good.", 10);
    x.say("Number one, God sees you where you are.", 600);
    x.done();
    x.say("If you want to give your life to Jesus, we will pray with you at the end.", 300);
    expect(x.ctx.state().conclusionAt).not.toBeNull();
    x.say("Number two, God has a plan for your life.", 120);
    x.done();
    expect(x.ctx.state().points.map((p) => p.label)).toEqual(["Point 1", "Point 2"]);
    expect(x.ctx.state().conclusionAt).toBeNull();
  });

  it("a short list inside a point, then the count going on: the list was the point's (Godman Akinlabi)", () => {
    const x = sermon();
    x.say("Number one, the pit is not the end of the story.");
    x.done();
    x.say("Number two, your role may change, but your calling remains.", 240);
    x.done();
    x.say("Number three mindset I want you to carry in this season. Discern the soil.", 240);
    x.done();
    x.say("Number one, is the delay demanding compromise of the assignment?", 240);
    x.say("Is there a compromise that this season is demanding from me?", 5);
    x.done();
    x.say("Number two is anything growing underneath the ground.", 60);
    x.say("Roots grow before the tree shows.", 5);
    x.done();
    x.say("Number four thinking for the seasons of incubation is you need to guard your heart.", 200);
    x.done();
    const st = x.ctx.state();
    expect(st.points.map((p) => p.label)).toEqual(["Point 1", "Point 2", "Point 3", "Point 4"]);
    expect(st.points[2].subPoints.length).toBe(2);
  });

  it("numbers inside a story aren't points ('Level two was interpreting the dream')", () => {
    const x = sermon();
    x.say("Number one, the pit is not the end of the story.");
    x.done();
    x.say("I remember one of the first sermons I sat down to write by myself.", 200);
    x.say("Level one was having the dream.", 5);
    x.say("Level two was interpreting the dream.", 5);
    x.done();
    expect(x.ctx.state().points.map((p) => p.label)).toEqual(["Point 1"]);
  });

  it("stays small over a long service, and reads back as plain lines", () => {
    const x = sermon();
    for (let i = 0; i < 3000; i++) {
      if (i % 500 === 0) x.say(`Number ${["one", "two", "three", "four", "five", "six"][i / 500]}, a point about grace number ${i}.`, 5);
      else x.say("And the grace of God is sufficient for you in every season of life.", 5);
      if (i % 50 === 0) x.ref(46, 12, 9, "2 Corinthians 12:9", "quoted");
    }
    x.done();
    const o = x.ctx.outline();
    expect(JSON.stringify(o).length).toBeLessThan(90_000);
    expect(o.theme).toContain("grace");
    expect(outlineText(o)).toContain("Point 1");
  });
});

describe("the point a scripture is shown under", () => {
  it("is the latest point signposted before it, whatever the context made of it", () => {
    const x = sermon();
    x.say("Number one, launch out into the deep.");
    x.done();
    x.say("I remember when I was a boy in the village.", 200);
    x.ref(LUKE, 5, 4, "Luke 5:4", "quoted");
    x.ref(JAMES, 1, 22, "James 1:22");
    x.done();
    x.say("Number two, obey the word even when it makes no sense.", 300);
    x.ref(LUKE, 5, 5, "Luke 5:5");
    // Named before the tracker had heard the point out: under it once it has.
    x.done();
    const o = x.ctx.state();
    expect(pointHeardAt(o, 0)).toBeNull();
    expect(scripturesUnder(o, 0).map((u) => u.label)).toEqual(["James 1:22"]);
    expect(scripturesUnder(o, 1).map((u) => u.label)).toEqual(["Luke 5:5"]);
    expect(outlineText(o)).toContain("Point 1 · scriptures James 1:22");
    // The console's list: from a point's signpost to the next point's.
    expect(scripturesBetween(o, o.points[0].startedAt, o.points[1].startedAt).map((u) => u.label)).toEqual(["James 1:22"]);
  });
});
