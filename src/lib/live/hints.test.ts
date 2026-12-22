import { describe, expect, it } from "vitest";
import { bookKeyterms, TRANSLATION_KEYTERMS } from "@/lib/scripture/books";
import { fitHints, HINTS_WEIGHT, weightOf } from "./hints";

const weight = (terms: string[]) => terms.reduce((n, t) => n + weightOf(t), 0);

describe("the words the transcriber is told to expect", () => {
  // Songs like those that had the connection refused (Harvesting Faith, 2026-12-06).
  const songs = ["Ayo igbala layo mi", "E tobi o baba oma tobi o", "Gbogbo aye n wariri", "Olagbara oh", "Arabataribiti", "Eledumare", "Chineke", "Olorun", "Oluwa", "Alagbara", "Atobiju", "Unending Joy", ...Array.from({ length: 80 }, (_, i) => `Olugbala ${i}`)];

  it("never more than the Bible list alone, which has always been let in", () => {
    const alone = weight([...bookKeyterms(), ...TRANSLATION_KEYTERMS]);
    for (const own of [[], songs, Array.from({ length: 80 }, (_, i) => `righteousness ${i}`)]) {
      const out = fitHints(bookKeyterms(), own, TRANSLATION_KEYTERMS);
      expect(weight(out)).toBeLessThanOrEqual(HINTS_WEIGHT);
      expect(HINTS_WEIGHT).toBeLessThan(alone);
      expect(out.length).toBeLessThanOrEqual(bookKeyterms().length + TRANSLATION_KEYTERMS.length);
    }
    expect(weight(fitHints([], songs, []))).toBeLessThanOrEqual(HINTS_WEIGHT);
  });

  it("with many songs, every Bible book stays, then songs, then the translations named most", () => {
    const out = fitHints(bookKeyterms(), songs, TRANSLATION_KEYTERMS);
    for (const b of bookKeyterms()) expect(out).toContain(b);
    expect(out).toContain("Ayo igbala layo mi");
    for (const t of ["KJV", "NKJV", "NIV", "NLT", "ESV", "King James"]) expect(out).toContain(t);
  });

  it("only short plain words get through from the browser", () => {
    expect(fitHints([], ["Chineke", "  two   words ", "x", "a&model=evil", 7, "é".repeat(50), "Chineke"], [])).toEqual(["Chineke", "two words"]);
    expect(fitHints([], "not a list", [])).toEqual([]);
  });
});
