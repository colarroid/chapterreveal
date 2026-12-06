import { describe, expect, it } from "vitest";
import { Unsettled, sameLine } from "./unsettled";

describe("words heard but never finished", () => {
  it("knows a revised reading from a new line", () => {
    expect(sameLine("you are", "you are worthy of")).toBe(true);
    expect(sameLine("you are worth", "you are worthy lord")).toBe(true);
    expect(sameLine("you are worthy", "ekele diri gi")).toBe(false);
  });

  it("gives back a line dropped for a new one, not one that finished", () => {
    const u = new Unsettled();
    expect(u.hear("you are", false)).toBeNull();
    expect(u.hear("you are worthy", false)).toBeNull();
    // Dropped: the next line starts without it finishing.
    expect(u.hear("ekele", false)).toBe("you are worthy");
  });

  it("returns the dropped reading when the next one starts", () => {
    const u = new Unsettled();
    u.hear("you are worthy", false);
    expect(u.hear("ekele diri", false)).toBe("you are worthy");
    // Finished: nothing dropped.
    u.hear("ekele diri gi", true);
    expect(u.hear("holy holy", false)).toBeNull();
    // One word isn't kept.
    const v = new Unsettled();
    v.hear("oh", false);
    expect(v.hear("ekele diri", false)).toBeNull();
  });
});
