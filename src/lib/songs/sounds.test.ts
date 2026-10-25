import { describe, expect, it } from "vitest";
import { SongIndex } from "./matcher";
import { pickSounds, soundsBySong } from "./sounds";

// Made-up lyrics. "Oba" is sung in a language the transcriber doesn't know:
// its words on screen are nothing like what comes back.
const songs = [
  {
    id: "oba",
    title: "Oba Nla",
    slides: [{ text: "Oba to ga ju gbogbo won lo\nOlorun agbaye" }, { text: "Iwo nikan ni mo gbekele\nEmi yio yin o" }],
  },
  {
    id: "river",
    title: "River of Mercy",
    slides: [{ text: "Down by the river of mercy\nI lay my burdens down" }, { label: "Chorus", text: "I love you Lord\nI lift my voice to you" }],
  },
];
const library = new SongIndex(songs);
const oba = 0;

describe("learning how a song is heard", () => {
  it("keeps the lines the lyrics don't explain, with their slide", () => {
    const picked = pickSounds(
      [
        { text: "oh bah toga jew bogus one low", slide: 0 },
        { text: "all around agbaye", slide: 0 },
        { text: "evil knee can knee mo bake a lay", slide: 1 },
      ],
      "oba",
      library,
      oba,
    );
    expect(picked).toEqual([
      { slide: 0, line: "oh bah toga jew bogus one low" },
      { slide: 1, line: "evil knee can knee mo bake a lay" },
    ]);
  });

  it("doesn't learn another song's line, or a line this song's words already explain", () => {
    const picked = pickSounds(
      [
        // River of Mercy's chorus, sung while Oba was left on screen.
        { text: "i love you lord i lift my voice to you", slide: 0 },
        // Oba's own words, heard right for once.
        { text: "oba to ga ju gbogbo won lo olorun agbaye", slide: 0 },
        { text: "oh bah toga jew bogus one low", slide: 0 },
      ],
      "oba",
      library,
      oba,
    );
    expect(picked.map((p) => p.line)).toEqual(["oh bah toga jew bogus one low"]);
  });

  it("finds the song from its learned sounds next time, at the right slide", () => {
    const heard = soundsBySong([
      { song_id: "oba", slide: 0, line: "oh bah toga jew bogus one low" },
      { song_id: "oba", slide: 0, line: "all around agbaye all around" },
      { song_id: "oba", slide: 1, line: "evil knee can knee mo bake a lay" },
    ]);
    const learned = new SongIndex(songs.map((s) => ({ ...s, heard: heard.get(s.id) })));
    const first = learned.match("oh bah toga jew bogus one low all around agbaye");
    expect(first?.confident).toBe(true);
    expect(learned.songs[first!.song].id).toBe("oba");
    expect(first!.slide).toBe(0);
    const second = learned.match("evil knee can knee mo bake a lay", { song: oba, slide: 0 });
    expect(learned.songs[second!.song].id).toBe("oba");
    expect(second!.slide).toBe(1);
    // Without the learning, nothing.
    expect(library.match("oh bah toga jew bogus one low all around agbaye")?.confident ?? false).toBe(false);
  });

  it("doesn't learn an already-learned line again", () => {
    const heard = soundsBySong([{ song_id: "oba", slide: 0, line: "oh bah toga jew bogus one low" }]);
    const learned = new SongIndex(songs.map((s) => ({ ...s, heard: heard.get(s.id) })));
    expect(pickSounds([{ text: "oh bah toga jew bogus one low", slide: 0 }], "oba", learned, oba)).toEqual([]);
  });
});
