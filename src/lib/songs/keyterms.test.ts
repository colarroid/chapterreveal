import { describe, expect, it } from "vitest";
import { songKeyterms } from "./keyterms";

const song = (title: string, ...slides: string[]) => ({ title, slides: slides.map((text) => ({ text })) });
const has = (terms: string[]) => terms.map((t) => t.toLowerCase());

describe("songKeyterms", () => {
  // The owner's test, 2026-12-24: "Omemma" was heard as "Oh name", though its song was up.
  it("hints the Nigerian words English listening gets wrong, wherever they are in the line", () => {
    const t = has(songKeyterms([song("Omemma Chandler Moore", "Omemma\nAlways on time", "You can't do no wrong\nOmemma"), song("Praise", "Olorun agbaye o tobi\nOluwa mi, Jesu", "Imela, ekele diri gi\nUbangiji na, Baba")]));
    for (const w of ["omemma", "olorun", "oluwa", "jesu", "imela", "ekele", "ubangiji", "baba", "agbaye", "tobi"]) expect(t).toContain(w);
  });

  it("leaves plain English out", () => {
    const t = has(songKeyterms([song("Grace", "Unto the one above alone\nI will arise and adore you", "Into your arms, gonna open up\nWhoa, alive again anywhere")]));
    expect(t).toEqual(["grace"]);
  });

  it("puts the most sung first", () => {
    const t = has(songKeyterms([song("X Y", "Oluwa", "Omemma\nOmemma", "Omemma")]));
    expect(t.indexOf("omemma")).toBeLessThan(t.indexOf("oluwa"));
  });
});
