import { describe, expect, it } from "vitest";
import { PDF_PAGE_PX, pageScale } from "./pdf-pages";

describe("pageScale", () => {
  it("makes the longest side the screen size", () => {
    expect(960 * pageScale(960, 540)).toBe(PDF_PAGE_PX);
    expect(842 * pageScale(595, 842)).toBeCloseTo(PDF_PAGE_PX);
  });
  it("doesn't divide by nothing", () => {
    expect(Number.isFinite(pageScale(0, 0))).toBe(true);
  });
});
