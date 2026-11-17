import { describe, expect, it } from "vitest";
import { leadAndBig, neonLines } from "./neon";

describe("Neon lyrics: translations in brackets go on a small line of their own, brackets kept", () => {
  it("takes ( ) and [ ] out of the line", () => {
    expect(neonLines(["Oluwa o (Oh Lord)"])).toEqual([{ words: ["Oluwa", "o"], notes: ["(Oh Lord)"] }]);
    expect(neonLines(["Emi o ni ku [I will not die] o"])).toEqual([{ words: ["Emi", "o", "ni", "ku", "o"], notes: ["[I will not die]"] }]);
  });

  it("keeps a line that's only a translation as just its note", () => {
    expect(neonLines(["Ese o", "(Thank you)"])).toEqual([
      { words: ["Ese", "o"], notes: [] },
      { words: [], notes: ["(Thank you)"] },
    ]);
  });

  it("follows a bracket left open into the next line", () => {
    expect(neonLines(["Baba mi (my Father,", "you are good) Oluwa"])).toEqual([
      { words: ["Baba", "mi"], notes: ["(my Father,"] },
      { words: ["Oluwa"], notes: ["you are good)"] },
    ]);
  });

  it("leaves lines without brackets as they are", () => {
    expect(neonLines(["Your Love is kind"])).toEqual([{ words: ["Your", "Love", "is", "kind"], notes: [] }]);
    expect(neonLines(["()"])).toEqual([{ words: [], notes: [] }]);
  });
});

describe("Neon lyrics: the large part of a line", () => {
  it("is the last word, or the last two when it ends on a short sound", () => {
    expect(leadAndBig(["Your", "Love", "is", "kind"])).toEqual({ lead: "Your Love is", big: "kind" });
    expect(leadAndBig(["Oluwa", "o", "se", "o"])).toEqual({ lead: "Oluwa o", big: "se o" });
    expect(leadAndBig(["You", "love", "me", "too", "much", "o"])).toEqual({ lead: "You love me too", big: "much o" });
    expect(leadAndBig(["o"])).toEqual({ lead: "", big: "o" });
    expect(leadAndBig([])).toEqual({ lead: "", big: "" });
  });
});
