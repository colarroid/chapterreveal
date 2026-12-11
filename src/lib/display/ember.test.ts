import { describe, expect, it } from "vitest";
import { cssRgb, emberColors } from "./ember";

describe("emberColors", () => {
  it("takes the background's colour, made vivid", () => {
    expect(cssRgb(emberColors({ type: "color", color: "#020a24" }).glow)).toBe("14 71 255");
    expect(cssRgb(emberColors({ type: "color", color: "#1c0303" }).glow)).toBe("255 27 27");
    expect(cssRgb(emberColors({ type: "gradient", from: "#4c1d95", to: "#0f0520", angle: 150 }).glow)).toBe("130 50 255");
  });
  it("blue for a picture, a video, black or grey", () => {
    const blue = cssRgb(emberColors({ type: "color", color: "#000000" }).glow);
    expect(cssRgb(emberColors({ type: "image", url: "x" }).glow)).toBe(blue);
    expect(cssRgb(emberColors({ type: "color", color: "#333333" }).glow)).toBe(blue);
  });
  it("the smoke is a lighter shade of the glow", () => {
    const { glow, tint } = emberColors({ type: "color", color: "#1c0303" });
    expect(tint[0]).toBe(1);
    expect(tint[1]).toBeGreaterThan(glow[1]);
  });
});
