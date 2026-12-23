import { describe, expect, it } from "vitest";
import { soundGauge } from "./sound-gauge";

const rms = (db: number) => 10 ** (db / 20);
/** Plays levels (dBFS, 40 ms apart) and gives what the gauge says for each. */
function play(levels: number[], gauge = soundGauge(), from = 0) {
  return levels.map((db, i) => gauge({ rms: rms(db), peak: 0 }, from + i * 40));
}
const seconds = (s: number, at: (i: number) => number) => Array.from({ length: s * 25 }, (_, i) => at(i));
/** A hum that wavers a little, as they do. */
const hum = (db: number) => (i: number) => db + Math.sin(i * 1.7) * 1.5;
/** Words with short gaps between them. */
const speech = (db: number, room: number) => (i: number) => (i % 20 < 14 ? db + Math.sin(i) * 3 : room);

describe("soundGauge", () => {
  it("is nothing with no reading, or true silence", () => {
    const gauge = soundGauge();
    expect(gauge(undefined, 0)).toBe(0);
    expect(gauge({ rms: 0, peak: 0 }, 40)).toBe(0);
  });

  it.each([-70, -55, -45, -34])("stays at nothing for a steady hum of %i dB", (db) => {
    expect(Math.max(...play(seconds(20, hum(db))))).toBe(0);
  });

  it.each([
    ["a sound desk", -18, -55],
    ["a quiet laptop microphone", -40, -58],
    ["a noisy hall", -16, -40],
  ])("moves for speech through %s, and stops after it", (_, voice, room) => {
    const gauge = soundGauge();
    expect(Math.max(...play(seconds(3, hum(room)), gauge))).toBe(0);
    const heard = play(seconds(5, speech(voice, room)), gauge, 3000);
    expect(heard.filter((v) => v > 0.2).length / heard.length).toBeGreaterThan(0.6);
    expect(Math.max(...play(seconds(3, hum(room)), gauge, 8000))).toBe(0);
  });

  it("keeps moving through minutes of singing without a pause", () => {
    const sung = play(seconds(180, (i) => -20 + Math.sin(i) * 2));
    expect(Math.min(...sung.slice(-250))).toBeGreaterThan(0.2);
  });

  it("stops when the readings do", () => {
    const gauge = soundGauge();
    play(seconds(1, hum(-55)), gauge);
    const reading = { rms: rms(-15), peak: 0.4 };
    expect(gauge(reading, 1000)).toBeGreaterThan(0.5);
    expect(gauge(reading, 1300)).toBeGreaterThan(0.5);
    expect(gauge(reading, 1600)).toBe(0);
  });
});
