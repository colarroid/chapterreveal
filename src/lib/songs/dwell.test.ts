import { describe, expect, it } from "vitest";
import { learnDwell, nextDue, type Shown } from "./dwell";

const at = (s: number) => new Date(Date.UTC(2026, 11, 6, 10, 0, s)).toISOString();
const row = (service: string, song: string, slide: number, s: number): Shown => ({ service_id: service, song_id: song, slide, at: at(s) });

describe("how long a church keeps a card up", () => {
  const rows = [
    // Service 1: card 0 for 20 s, card 1 for 30 s, then another song.
    row("a", "S", 0, 0), row("a", "S", 1, 20), row("a", "S", 2, 50), row("a", "T", 0, 400),
    // Service 2: card 0 for 24 s, card 1 for 2 s (skipped through), card 2 left up 10 min.
    row("b", "S", 0, 0), row("b", "S", 1, 24), row("b", "S", 2, 26), row("b", "S", 3, 626),
  ];
  const d = learnDwell(rows);

  it("uses a card's own times once it has two", () => {
    expect(d.typical("S", 0)).toBe(22_000);
  });

  it("falls back to the song's, then nothing, and ignores skips, pauses and song changes", () => {
    // Card 1: one time (30 s; the 2 s skip doesn't count): not enough alone; the song has 3 (20, 30, 24).
    expect(d.typical("S", 1)).toBe(24_000);
    // Another song, and too few times across the church: nothing to go on.
    expect(d.typical("T", 0)).toBeNull();
  });

  it("says the next card is due after the typical time, never in the first seconds", () => {
    expect(nextDue(d, "S", 0, 21_000)).toBe(false);
    expect(nextDue(d, "S", 0, 22_000)).toBe(true);
    expect(nextDue(d, "T", 0, 60_000)).toBe(false);
    const quick = learnDwell([row("c", "Q", 0, 0), row("c", "Q", 1, 4), row("d", "Q", 0, 0), row("d", "Q", 1, 4)]);
    expect(nextDue(quick, "Q", 0, 5_000)).toBe(false);
    expect(nextDue(quick, "Q", 0, 8_000)).toBe(true);
  });
});
