import { describe, expect, it } from "vitest";
import { cleanLook, cleanTicker, DEFAULT_LOOK, oneLine, paceRate, shortTitle } from "./ticker";

const OWN = "https://res.cloudinary.com/x/image/upload/scriptures/backgrounds/c/band.jpg";
const media = (u: unknown) => u === OWN;

describe("an announcement on the screens", () => {
  it("keeps what it knows and puts anything odd back to the default", () => {
    expect(cleanLook({ position: "top", lower: false, speed: "fast", size: "huge", color: "#FF0000", background: "red" }, media)).toEqual({ ...DEFAULT_LOOK, position: "top", lower: false, pace: 7, color: "#ff0000" });
    // The pace, kept in range; an old speed on the new, slower scale.
    expect(cleanLook({ pace: 99 }, media).pace).toBe(10);
    expect(cleanLook({ pace: 2.4 }, media).pace).toBe(2);
    expect(cleanLook({ speed: "medium" }, media).pace).toBe(5);
    // The fastest is what the slowest was; the slowest a fifth of that.
    expect(paceRate(10)).toBeCloseTo(0.02, 6);
    expect(paceRate(1)).toBeCloseTo(0.02 / 12, 6);
    expect(paceRate(10)).toBeGreaterThan(paceRate(9));
    expect(cleanLook(null, media)).toEqual(DEFAULT_LOOK);
  });
  it("shows a band picture only from this app's own storage", () => {
    expect(cleanLook({ image: OWN, public_id: "scriptures/backgrounds/c/band" }, media)).toMatchObject({ image: OWN, public_id: "scriptures/backgrounds/c/band" });
    expect(cleanLook({ image: "https://evil.example/x.jpg", public_id: "x" }, media)).not.toHaveProperty("image");
  });
  it("is nothing without words, or when taken down", () => {
    expect(cleanTicker({ id: "a", text: "   " }, media)).toBeNull();
    expect(cleanTicker({ off: true, at: 5 }, media)).toBeNull();
    expect(cleanTicker({ id: "a", text: "  Youth camp\n  Sunday ", at: 9 }, media)).toMatchObject({ id: "a", text: "Youth camp\n  Sunday", at: 9 });
  });
  it("crosses the band as one line, its lines apart", () => {
    expect(oneLine("Youth camp sign-ups close Sunday.\n\nMidweek service Wednesday 6pm")).toBe("Youth camp sign-ups close Sunday. • Midweek service Wednesday 6pm");
  });
});

describe("an announcement's name", () => {
  it("is its first words, cut at a word", () => {
    expect(shortTitle("Please if your car is camry HYT67LLP RED, come ad repark. you are needed at the car park")).toBe("Please if your car is camry HYT67LLP…");
    expect(shortTitle("Midweek service Wednesday 6pm")).toBe("Midweek service Wednesday 6pm");
  });
});
