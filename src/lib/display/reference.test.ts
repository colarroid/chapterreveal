import { describe, expect, it } from "vitest";
import { cleanTheme, DEFAULT_DISPLAY } from "./theme";

describe("the reference line's settings", () => {
  const base = DEFAULT_DISPLAY.scripture;
  it("keeps what the church set", () => {
    expect(cleanTheme({ ...base, reference: { color: "#facc15", translationColor: "#ffffff", scale: 1.4, place: "bottom-right" } }, base).reference).toEqual({ color: "#facc15", translationColor: "#ffffff", scale: 1.4, place: "bottom-right" });
  });
  it("puts anything out of range back to the usual", () => {
    expect(cleanTheme({ ...base, reference: { color: "red; background:url(x)", scale: 9, place: "middle" } }, base).reference).toEqual({ color: "#ffffff", scale: 2, place: "below" });
  });
  it("is left unset on a look saved before it existed", () => {
    expect(cleanTheme({ ...base }, base).reference).toBeUndefined();
  });
});
