import { describe, expect, it } from "vitest";
import { withLookAlikes } from "./clean-html";

describe("look-alike fonts", () => {
  it("puts each Microsoft font's look-alike right after it", () => {
    expect(withLookAlikes('font-family: "Calibri", system-ui, sans-serif; font-size: 20px')).toBe("font-family: \"Calibri\", 'Carlito', system-ui, sans-serif; font-size: 20px");
    expect(withLookAlikes("color:red;font-family:Times New Roman,serif")).toBe("color:red;font-family: Times New Roman, 'Tinos', serif");
  });
  it("leaves other fonts, and lists that already have it, alone", () => {
    expect(withLookAlikes("font-family: rdkf-abc123, sans-serif")).toBe("font-family: rdkf-abc123, sans-serif");
    expect(withLookAlikes("font-family: Calibri, Carlito")).toBe("font-family: Calibri, Carlito");
  });
});
