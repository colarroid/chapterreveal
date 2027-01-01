import { describe, expect, it } from "vitest";
import { EARLY_MS, POOR_SOUND_MS, SAY_LOW_MS, SoundCheck } from "./sound-check";

const MINUTE = 60_000;
const START = 1_000_000_000;
const GOOD = "the lord is my shepherd I shall not want he makes me lie down";

/** Runs whole minutes, returning whether it says the sound is poor at the end. */
function run(check: SoundCheck, from: number, minutes: number, rms: number, text = "") {
  let poor = false;
  for (let m = 1; m <= minutes; m++) {
    for (let i = 0; i < 20; i++) check.level(rms);
    if (text) check.words(text);
    poor = check.isPoor(from + m * MINUTE);
  }
  return poor;
}

describe("SoundCheck", () => {
  it("says nothing while the service is heard well", () => {
    const check = new SoundCheck();
    check.reset(START);
    expect(run(check, START, 30, 0.1, GOOD)).toBe(false);
  });

  it("says nothing before the time is up", () => {
    const check = new SoundCheck();
    check.reset(START);
    expect(run(check, START, POOR_SOUND_MS / MINUTE - 1, 0.002, GOOD)).toBe(false);
  });

  it("tells the operator when the level stays low", () => {
    const check = new SoundCheck();
    check.reset(START);
    expect(run(check, START, POOR_SOUND_MS / MINUTE, 0.002, GOOD)).toBe(true);
  });

  it("says it by the input sooner than it's put in the record", () => {
    const check = new SoundCheck();
    check.reset(START);
    expect(run(check, START, SAY_LOW_MS / MINUTE, 0.002, GOOD)).toBe(false);
    expect(check.isPoor(START + SAY_LOW_MS, SAY_LOW_MS)).toBe(true);
  });

  it("says nothing about a quiet feed whose words come through (Habitat, 2026-12-23)", () => {
    const check = new SoundCheck();
    check.reset(START);
    expect(run(check, START, 56, 0.002, `${GOOD} ${GOOD} ${GOOD}`)).toBe(false);
  });

  it("tells the operator when sound comes in but no words come out", () => {
    const check = new SoundCheck();
    check.reset(START);
    expect(run(check, START, POOR_SOUND_MS / MINUTE, 0.1)).toBe(true);
  });

  it("starts again after one good minute", () => {
    const check = new SoundCheck();
    check.reset(START);
    expect(run(check, START, 7, 0.002)).toBe(false);
    expect(run(check, START + 7 * MINUTE, 1, 0.1, GOOD)).toBe(false);
    expect(run(check, START + 8 * MINUTE, 7, 0.002)).toBe(false);
  });

  it("clears once the sound is good again", () => {
    const check = new SoundCheck();
    check.reset(START);
    expect(run(check, START, 10, 0.002)).toBe(true);
    expect(run(check, START + 10 * MINUTE, 1, 0.1, GOOD)).toBe(false);
  });

  it("says so early when sound comes in but not one word has been made out", () => {
    const check = new SoundCheck();
    check.reset(START);
    for (let i = 0; i < 40; i++) check.level(0.1);
    expect(check.isPoor(START + EARLY_MS - 1)).toBe(false);
    expect(check.isPoor(START + EARLY_MS)).toBe(true);
    check.words("good morning church");
    expect(check.isPoor(START + EARLY_MS + 1)).toBe(false);
  });

  it("leaves a silent start to the silent-input warning", () => {
    const check = new SoundCheck();
    check.reset(START);
    for (let i = 0; i < 40; i++) check.level(0.001);
    expect(check.isPoor(START + EARLY_MS)).toBe(false);
  });

  it("starts again after a reset, for a dropped connection", () => {
    const check = new SoundCheck();
    check.reset(START);
    expect(run(check, START, 7, 0.002)).toBe(false);
    check.reset(START + 7 * MINUTE);
    expect(run(check, START + 7 * MINUTE, 7, 0.002)).toBe(false);
  });
});
