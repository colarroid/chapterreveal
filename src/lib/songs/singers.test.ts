import { describe, expect, it } from "vitest";
import { HEARD_FOR_MS, mostlyEnglish, NOT_AFTER_HEARD_MS, OVER_MS, SingersHeard } from "./singers";

const S = 1000;
/** The operator steps a slide every 20 s, from `from` up to `to`. */
const stepping = (s: SingersHeard, from: number, to: number) => {
  for (let t = from; t <= to; t += 20 * S) s.step(t, true);
};

describe("SingersHeard", () => {
  it("speaks up after a minute of a song stepped through with none of it heard", () => {
    const s = new SingersHeard();
    stepping(s, 0, 60 * S);
    expect(s.state(55 * S)).toBe("unknown");
    expect(s.state(60 * S)).toBe("not");
  });

  it("words that aren't the song's don't count as hearing it", () => {
    const s = new SingersHeard();
    stepping(s, 0, 60 * S);
    s.line(0, 30 * S);
    expect(s.state(60 * S)).toBe("not");
  });

  it("says nothing about lyrics left up while someone talks", () => {
    const s = new SingersHeard();
    s.step(0, true);
    expect(s.state(10 * 60 * S)).toBe("unknown");
  });

  it("goes as soon as the song is heard, and says so once it's clear", () => {
    const s = new SingersHeard();
    stepping(s, 0, 80 * S);
    expect(s.state(80 * S)).toBe("not");
    s.line(0.8, 81 * S);
    expect(s.state(82 * S)).toBe("unknown");
    s.line(3, 85 * S);
    expect(s.state(86 * S)).toBe("clear");
    expect(s.state(85 * S + HEARD_FOR_MS)).toBe("unknown");
  });

  it("waits longer once the singers have been heard", () => {
    const s = new SingersHeard();
    s.line(3, 0);
    stepping(s, 0, 200 * S);
    expect(s.state(NOT_AFTER_HEARD_MS - S)).toBe("unknown");
    expect(s.state(NOT_AFTER_HEARD_MS)).toBe("not");
  });

  it("stays from one song to the next, and goes when the singing is over", () => {
    const s = new SingersHeard();
    stepping(s, 0, 60 * S);
    expect(s.state(60 * S)).toBe("not");
    expect(s.state(150 * S)).toBe("not");
    expect(s.state(60 * S + OVER_MS + S)).toBe("unknown");
  });

  it("says nothing over a song it can't read, or while nothing could be heard", () => {
    const s = new SingersHeard();
    stepping(s, 0, 60 * S);
    expect(s.state(60 * S)).toBe("not");
    s.step(70 * S, false);
    expect(s.state(71 * S)).toBe("unknown");
    stepping(s, 80 * S, 120 * S);
    s.restart();
    expect(s.state(141 * S)).toBe("unknown");
  });
});

describe("mostlyEnglish", () => {
  it("tells English lyrics from Yoruba and Igbo ones", () => {
    expect(mostlyEnglish([{ text: "What a Friend we have in Jesus,\nAll our sins and griefs to bear!" }])).toBe(true);
    expect(mostlyEnglish([{ text: "Mo ti ri oore Oluwa\nẸ bá mi gbé Jesu ga" }])).toBe(false);
    expect(mostlyEnglish([{ text: "Chineke idi mma\nEkele diri gi" }])).toBe(false);
    expect(mostlyEnglish([])).toBe(false);
  });
});
