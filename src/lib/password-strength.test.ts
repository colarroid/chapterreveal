import { describe, expect, it } from "vitest";
import { passwordStrength } from "./password-strength";

describe("passwordStrength", () => {
  it("turns down short, common and repetitive passwords", () => {
    expect(passwordStrength("Ab1!")).toBe("weak");
    expect(passwordStrength("Password123")).toBe("weak");
    expect(passwordStrength("aaaaaaaa1")).toBe("weak");
    expect(passwordStrength("onlyletters")).toBe("weak");
  });
  it("turns down a password made from the person's own details", () => {
    expect(passwordStrength("Michael2026!", ["Michael", "m@example.com"])).toBe("weak");
    expect(passwordStrength("Sunshine2026!", ["", "sunshine@example.com"])).toBe("weak");
  });
  it("rates the rest", () => {
    expect(passwordStrength("harvest42")).toBe("fair");
    expect(passwordStrength("Harvest-Field42")).toBe("strong");
    expect(passwordStrength("correct horse battery staple")).toBe("strong");
  });
});
