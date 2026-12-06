import { describe, expect, it } from "vitest";
import { MusicWithoutWords, MUSIC_WINDOW_MS } from "./music-words";

const run = (m: MusicWithoutWords, from: number, ms: number, loud: boolean) => {
  for (let t = from; t <= from + ms; t += 5000) m.level(loud, t);
  return from + ms;
};

describe("music heard with hardly a word", () => {
  it("says so after three minutes of loud sound and few words", () => {
    const m = new MusicWithoutWords(0);
    const t = run(m, 0, MUSIC_WINDOW_MS - 10_000, true);
    expect(m.is(t)).toBe(false);
    m.words("Jesus", t);
    const t2 = run(m, t, 15_000, true);
    expect(m.is(t2)).toBe(true);
  });

  it("not when the words come through, nor in quiet, nor after a reset", () => {
    const words = new MusicWithoutWords(0);
    for (let t = 0; t <= MUSIC_WINDOW_MS + 5000; t += 5000) {
      words.level(true, t);
      if (t % 20_000 === 0) words.words("you are worthy of all the praise", t);
    }
    expect(words.is(MUSIC_WINDOW_MS + 5000)).toBe(false);
    const quiet = new MusicWithoutWords(0);
    expect(quiet.is(run(quiet, 0, MUSIC_WINDOW_MS + 5000, false))).toBe(false);
    const m = new MusicWithoutWords(0);
    const t = run(m, 0, MUSIC_WINDOW_MS + 5000, true);
    m.reset(t);
    expect(m.is(run(m, t, 60_000, true))).toBe(false);
  });
});
