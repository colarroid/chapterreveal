import { describe, expect, it } from "vitest";
import { FollowEngine, type Heard, HAND_HOLD_MS, DRIVING_MS } from "./engine";
import { SongIndex } from "./matcher";

// Made-up lyrics.
const library = new SongIndex([
  {
    id: "river",
    title: "River of Mercy",
    slides: [
      { text: "Down by the river of mercy\nI lay my burdens down" },
      { text: "Every morning brand new\nYour kindness follows me" },
      { label: "Chorus", text: "I love you Lord\nI lift my voice to you" },
    ],
  },
  {
    id: "mountain",
    title: "Mountain Song",
    slides: [
      { text: "High on the mountain of glory\nThe trumpets sound for you" },
      { label: "Chorus", text: "I love you Lord\nI lift my voice to you" },
    ],
  },
  {
    // Starts with River of Mercy's first line, then goes its own way.
    id: "valley",
    title: "Valley Song",
    slides: [{ text: "Down by the river of mercy\nThe willows bend and sway" }, { text: "Silver water singing\nAll along the way" }],
  },
]);

function engine() {
  const e = new FollowEngine();
  e.library = library;
  return e;
}
const heard = (recent: string, more: Partial<Heard> = {}): Heard => ({ recent, final: true, current: null, follow: true, now: 0, ...more });

describe("FollowEngine", () => {
  it("puts a song up once two of its lines have been sung", () => {
    const e = engine();
    const one = e.hear(heard("i lay my burdens down every morning brand new", { now: 0 }));
    expect(one.show).toBeNull();
    expect(one.suggestions[0]?.id).toBe("river");
    const two = e.hear(heard("i lay my burdens down every morning brand new your kindness follows me", { now: 3000 }));
    expect(two).toMatchObject({ decision: "auto", show: { id: "river", slide: 1, how: "auto" } });
  });

  it("never puts a song up from a line another song shares", () => {
    const e = engine();
    // Sung twice, even: it's in River of Mercy and Valley Song alike.
    e.hear(heard("down by the river of mercy", { now: 0 }));
    const o = e.hear(heard("down by the river of mercy down by the river of mercy", { now: 3000 }));
    expect(o.show).toBeNull();
    expect(o.suggestions.map((s) => s.id).sort()).toEqual(["river", "valley"]);
  });

  it("only suggests while Follow is off", () => {
    const o = engine().hear(heard("down by the river of mercy i lay my burdens down", { follow: false }));
    expect(o.show).toBeNull();
    expect(o.decision).toBe("suggest");
    expect(o.suggestions[0]).toMatchObject({ id: "river", slide: 0 });
  });

  it("offers the songs a shared chorus could be, instead of guessing", () => {
    const o = engine().hear(heard("i love you lord i lift my voice to you"));
    expect(o.show).toBeNull();
    expect(o.suggestions.map((s) => s.id).sort()).toEqual(["mountain", "river"]);
  });

  it("stays on the locked song through a chorus another song shares", () => {
    const e = engine();
    e.shown("mountain", null, 0);
    const o = e.hear(heard("i love you lord i lift my voice to you", { current: { id: "mountain", slide: 0 }, now: 1000 }));
    expect(o.show).toEqual({ id: "mountain", slide: 1, how: "auto" });
  });

  it("goes to the next slide at the last line, and doesn't come back for it", () => {
    const e = engine();
    e.shown("river", null, 0);
    const at = { current: { id: "river", slide: 1 }, now: 1000 };
    const early = e.hear(heard("every morning brand new your kindness follows me", at));
    expect(early).toMatchObject({ decision: "early", show: { id: "river", slide: 2, how: "early" } });
    // The singer is still finishing slide 2's line: the screen stays ahead.
    const after = e.hear(heard("your kindness follows me", { current: { id: "river", slide: 2 }, now: 2000 }));
    expect(after.show).toBeNull();
  });

  it("within a song, waits for a half-heard phrase to settle before moving", () => {
    const e = engine();
    e.shown("river", null, 0);
    const at = { current: { id: "river", slide: 0 }, final: false, now: 1000 };
    expect(e.hear(heard("every morning brand new your", at)).show).toBeNull();
    expect(e.hear(heard("every morning brand new your kindness", { ...at, now: 1200 })).show).toMatchObject({ id: "river", slide: 1 });
  });

  it("puts a playlist song up after one line, where a library song needs two", () => {
    const line = "i lay my burdens down every morning brand new";
    const open = engine().hear(heard(line));
    expect(open.show).toBeNull();
    const e = engine();
    e.playlist = new SongIndex([library.songs[0], library.songs[1]]);
    const o = e.hear(heard(line));
    expect(o).toMatchObject({ decision: "auto", show: { id: "river", how: "auto" } });
    // Still never from a single line two songs share.
    const f = engine();
    f.playlist = new SongIndex([library.songs[0], library.songs[2]]);
    expect(f.hear(heard("down by the river of mercy")).show).toBeNull();
  });

  it("with no playlist, listens to the church's own songs first, and still to every song", () => {
    const line = "down by the river of mercy i lay my burdens down";
    const line2 = "every morning brand new your kindness follows me";
    // Their library has River of Mercy: it goes up as usual, after two lines.
    const e = engine();
    e.own = new SongIndex([library.songs[0]]);
    e.hear(heard(line, { now: 0 }));
    expect(e.hear(heard(line2, { now: 4000 })).show).toMatchObject({ id: "river", how: "auto" });
    // Their library doesn't have it: clearly sung, it still goes up.
    const f = engine();
    f.own = new SongIndex([library.songs[1]]);
    f.hear(heard(line, { now: 0 }));
    expect(f.hear(heard(line2, { now: 4000 })).show).toMatchObject({ id: "river", how: "auto" });
  });

  it("takes the church's own song over one from beyond its library that only shares a line", () => {
    // "Down by the river of mercy" opens both River of Mercy and Valley Song.
    const e = engine();
    e.own = new SongIndex([library.songs[2]]);
    const o = e.hear(heard("down by the river of mercy"));
    expect(o.chosen?.id ?? o.suggestions[0]?.id).toBe("valley");
  });

  it("puts one of the church's own songs up after one line when nothing else comes close", () => {
    const line = "i lay my burdens down every morning brand new your kindness follows me";
    // Not theirs: two lines, as any song.
    expect(engine().hear(heard(line)).show).toBeNull();
    const e = engine();
    e.own = new SongIndex([library.songs[0], library.songs[1]]);
    expect(e.hear(heard(line))).toMatchObject({ decision: "auto", show: { id: "river", how: "auto" } });
    // A line their song shares with another still waits.
    const f = engine();
    f.own = new SongIndex([library.songs[0], library.songs[2]]);
    expect(f.hear(heard("down by the river of mercy")).show).toBeNull();
  });

  it("doesn't offer songs for talk that shares a few words with them", () => {
    const o = engine().hear(heard("we went down to the river this morning and the kindness of the ushers"));
    expect(o.show).toBeNull();
    expect(o.suggestions).toEqual([]);
  });

  it("keeps songs outside the playlist to suggestions", () => {
    const e = engine();
    e.playlist = new SongIndex([library.songs[1]]);
    const o = e.hear(heard("down by the river of mercy i lay my burdens down"));
    expect(o.show).toBeNull();
    expect(o.suggestions[0]?.id).toBe("river");
  });
});

describe("FollowEngine, a wrong song", () => {
  it("is let go of, and not put up or suggested again for a while", () => {
    const e = new FollowEngine();
    e.library = library;
    e.shown("river", null, 0);
    e.reject("river", 1000);
    expect(e.follower.lock).toBeNull();
    const line = "i lay my burdens down every morning brand new your kindness follows me";
    for (const now of [2000, 5000, 8000]) {
      const o = e.hear({ recent: line, final: true, current: null, follow: true, now });
      expect(o.show).toBeNull();
      expect(o.suggestions.some((s) => s.id === "river")).toBe(false);
    }
  });

  it("comes back if the operator picks it after all", () => {
    const e = new FollowEngine();
    e.library = library;
    e.reject("river", 0);
    e.shown("river", null, 1000);
    expect(e.follower.lock?.id).toBe("river");
  });
});

describe("FollowEngine, one line sung over and over", () => {
  it("doesn't put a song up from a single line, however often it's sung", () => {
    const e = new FollowEngine();
    e.library = library;
    let t = 0;
    for (const recent of ["i lay my burdens down", "i lay my burdens down i lay my burdens down", "i lay my burdens down i lay my burdens down"]) {
      t += 3000;
      expect(e.hear({ recent, final: true, current: null, follow: true, now: t }).show).toBeNull();
    }
  });
});

describe("FollowEngine, a song's sung order", () => {
  it("goes early to the next slide in the order sung, not as written", () => {
    const e = new FollowEngine();
    e.library = library;
    e.shown("river", null, 0);
    // River is sung verse 1, chorus, verse 2: after slide 0 comes slide 2.
    const o = e.hear({ recent: "down by the river of mercy i lay my burdens down", final: true, current: { id: "river", slide: 0, next: 2 }, follow: true, now: 1000 });
    expect(o).toMatchObject({ decision: "early", show: { id: "river", slide: 2 } });
  });
});

describe("FollowEngine, a slide the operator put up", () => {
  // A hymn whose verses open alike: "Take my…" starts three slides.
  const hymns = new SongIndex([
    {
      id: "hymn",
      title: "Take My Life",
      slides: [
        { text: "Take my life and let it be\nConsecrated Lord to thee" },
        { text: "Take my moments and my days\nLet them flow in ceaseless praise" },
        { text: "Take my love my Lord I pour\nAt thy feet its treasure store" },
      ],
    },
  ]);
  const hymn = () => {
    const e = new FollowEngine();
    e.library = hymns;
    e.shown("hymn", null, 0, true, 0);
    return e;
  };
  const LINE1 = "take my moments and my days let them flow in ceaseless praise";
  const sung = (recent: string, now: number) => heard(recent, { current: { id: "hymn", slide: 0, next: 1 }, now });

  it("stays put for a while, even when the words open another slide too", () => {
    const e = hymn();
    expect(e.hear(sung("take my love my lord i pour at thy feet", 1000)).show).toBeNull();
    // Long enough after, the singing decides again: a jump past the next slide is only suggested.
    const o = e.hear(sung("take my love my lord i pour at thy feet", HAND_HOLD_MS + 2000));
    expect(o.show).toBeNull();
    expect(o.suggestions[0]).toMatchObject({ id: "hymn", slide: 2 });
  });

  // Replayed services (2026-12-06): moves to the next slide right 61 of 90, jumps 39 of 253.
  it("by itself only ever on to the next slide; a jump is suggested", () => {
    const e = hymn();
    expect(e.hear(sung("take my moments and my days let them flow in ceaseless praise", HAND_HOLD_MS + 2000)).show).toMatchObject({ id: "hymn", slide: 1 });
  });

  // Hope Nation, 2026-12-06: following raced the operator to the next slide, 6 s after their own move, 17 times.
  it("doesn't race the operator to the next slide either, until they've left it a while", () => {
    const e = hymn();
    expect(e.hear(sung("take my moments and my days let them flow", 6000)).show).toBeNull();
    expect(e.hear(sung("take my moments and my days let them flow", HAND_HOLD_MS + 2000)).show).toMatchObject({ id: "hymn", slide: 1 });
  });

  it("put back by the operator straight after it moved: only suggests for a while (the operator drives)", () => {
    const e = new FollowEngine();
    e.library = hymns;
    e.shown("hymn", null, 0);
    // Following moves to slide 1…
    expect(e.hear(sung(LINE1, 1000)).show).toMatchObject({ id: "hymn", slide: 1 });
    e.shown("hymn", { id: "hymn" }, 1000);
    // …and the operator puts slide 0 back five seconds later.
    e.shown("hymn", { id: "hymn" }, 6000, true, 0);
    const later = HAND_HOLD_MS + 10_000;
    const o = e.hear(sung(LINE1, later));
    expect(o.show).toBeNull();
    expect(o.suggestions[0]).toMatchObject({ id: "hymn", slide: 1 });
    // After the while, following moves again.
    expect(e.hear(sung(LINE1, 6000 + DRIVING_MS + 1000)).show).toMatchObject({ id: "hymn", slide: 1 });
  });

  it("doesn't hold a slide following put up", () => {
    const e = new FollowEngine();
    e.library = hymns;
    e.shown("hymn", null, 0);
    expect(e.hear(sung(LINE1, 1000)).show).toMatchObject({ id: "hymn", slide: 1 });
  });
});

// Harvesting Faith, 2026-11-29: the sermon kept offering songs, 11 to 16 cards
// a minute, each a few words it shared with some song ("clearly ahead" at 2).
describe("FollowEngine, talk that shares a few words with a song", () => {
  it("offers no other song for a sermon line", () => {
    // Scores 3.9 for River of Mercy, "clearly ahead": a card until now.
    const o = engine().hear(heard("when i came to church i lay my burdens down and went home", { follow: false }));
    expect(o.suggestions).toEqual([]);
  });
  it("still offers the next line of the song that's up, however faintly heard", () => {
    const o = engine().hear(heard("every morning brand new", { follow: false, current: { id: "river", slide: 0 } }));
    expect(o.suggestions[0]).toMatchObject({ id: "river", slide: 1 });
  });
});

// The console's Follow switch (2026-12-24): only within the song that's up.
describe("FollowEngine, the Follow switch", () => {
  const friend = new SongIndex([
    {
      id: "friend",
      title: "What a Friend",
      slides: [
        { text: "What a Friend we have in Jesus,\nAll our sins and griefs to bear!" },
        { text: "What a privilege to carry\nEverything to God in prayer!" },
        { text: "O what peace we often forfeit,\nO what needless pain we bear," },
        { text: "All because we do not carry\nEverything to God in prayer!" },
        { text: "Have we trials and temptations?\nIs there trouble anywhere?" },
      ],
    },
    { id: "grace", title: "Amazing Grace", slides: [{ text: "Amazing grace how sweet the sound\nThat saved a wretch like me" }, { text: "I once was lost but now am found\nWas blind but now I see" }] },
  ]);
  const on = (slide: number, at = 0) => {
    const e = new FollowEngine();
    e.library = friend;
    e.shown("friend", { id: "friend" }, at, true, slide);
    return e;
  };
  const line = (recent: string, slide: number, now: number, more: Partial<Heard> = {}) => heard(recent, { current: { id: "friend", slide, next: slide + 1 }, sameSong: true, now, ...more });
  const ONE = "what a friend we have in jesus all our sins and griefs to bear";
  const TWO = "what a privilege to carry everything to god in prayer";

  it("a last line another slide ends with too is the one on screen", () => {
    const e = new FollowEngine();
    e.library = friend;
    e.shown("friend", { id: "friend" }, 0);
    expect(e.hear(line(`${ONE} ${TWO}`, 1, 10_000)).show).toEqual({ id: "friend", slide: 2, how: "early" });
    e.shown("friend", { id: "friend" }, 60_000);
    expect(e.hear(line("all because we do not carry everything to god in prayer", 3, 61_000)).show).toEqual({ id: "friend", slide: 4, how: "early" });
  });

  it("never puts another song up", () => {
    const e = on(1);
    const grace = "amazing grace how sweet the sound that saved a wretch like me";
    e.hear(line(grace, 1, 60_000));
    const o = e.hear(line(`${grace} i once was lost but now am found was blind but now i see`, 1, 66_000));
    expect(o.show).toBeNull();
    expect(o.suggestions[0]).toMatchObject({ id: "grace" });
  });

  it("carries on once the slide picked by hand is heard being sung", () => {
    const e = on(1);
    expect(e.hear(line(TWO, 1, 2_000)).show).toBeNull();
    expect(e.hear(line(TWO, 1, 7_000)).show).toMatchObject({ slide: 2 });
  });

  it("starts sooner after a song is opened than after a slide is picked", () => {
    const e = new FollowEngine();
    e.library = friend;
    e.shown("friend", null, 0, true, 0);
    expect(e.hear(line(ONE, 0, 9_000)).show).toMatchObject({ slide: 1 });
  });

  it("goes nowhere from the last slide of the order", () => {
    const e = on(1);
    expect(e.hear(line(TWO, 1, 60_000, { current: { id: "friend", slide: 1, next: -1 } })).show).toBeNull();
  });

  it("off, says what it would have done and moves nothing", () => {
    const o = on(1).hear(line(TWO, 1, 60_000, { follow: false }));
    expect(o.show).toBeNull();
    expect(o.would).toEqual({ slide: 2, how: "early" });
    expect(on(1).hear(line("good morning church", 1, 60_000, { follow: false })).would).toBeNull();
  });
});
