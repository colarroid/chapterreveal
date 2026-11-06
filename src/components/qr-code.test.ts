import { describe, expect, it } from "vitest";
import { qrPath } from "./qr-code";

describe("qrPath", () => {
  it("draws a square code with a margin", () => {
    const { path, size } = qrPath("https://reedark.com/c/the-habitat-church");
    expect(size).toBeGreaterThanOrEqual(25);
    expect(path.startsWith("M2 2h1v1h-1z")).toBe(true);
  });
  it("changes with the link", () => {
    expect(qrPath("https://reedark.com/c/one").path).not.toBe(qrPath("https://reedark.com/c/two").path);
  });
});
