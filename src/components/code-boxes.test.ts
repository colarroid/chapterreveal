import { describe, expect, it } from "vitest";
import { codeDigits } from "./code-boxes";

describe("codeDigits", () => {
  it("keeps only digits", () => {
    expect(codeDigits("12 34-56")).toBe("123456");
  });
  it("stops at six", () => {
    expect(codeDigits("12345678")).toBe("123456");
  });
  it("is empty with no digits", () => {
    expect(codeDigits("abc")).toBe("");
  });
});
