import { describe, expect, it } from "vitest";
import { COUNTRIES, dialCode, knownCountry, withDialCode } from "./geo";

describe("phone numbers", () => {
  it("knows the calling codes churches sign up from", () => {
    expect(dialCode("NG")).toBe("+234");
    expect(dialCode("CA")).toBe("+1");
    expect(dialCode("GB")).toBe("+44");
    expect(dialCode("GH")).toBe("+233");
    expect(dialCode("AQ")).toBe("");
  });

  it("has a calling code for nearly every country", () => {
    const without = COUNTRIES.filter((c) => !dialCode(c.code)).map((c) => c.code);
    expect(without.length).toBeLessThan(10);
  });

  it("puts the country's code in front of a number typed without one", () => {
    expect(withDialCode("8255585616", "CA")).toBe("+1 8255585616");
    expect(withDialCode("0803 000 0000", "NG")).toBe("+234 803 000 0000");
    expect(withDialCode("+44 20 7946 0000", "CA")).toBe("+44 20 7946 0000");
    expect(withDialCode("00234 803 000 0000", "CA")).toBe("+234 803 000 0000");
    expect(withDialCode("  ", "CA")).toBe("");
  });

  it("turns a visitor's country into one the list knows, or the default", () => {
    expect(knownCountry("ca")).toBe("CA");
    expect(knownCountry("XX")).toBe("NG");
    expect(knownCountry(null)).toBe("NG");
  });
});
