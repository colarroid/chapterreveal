import { describe, expect, it } from "vitest";
import { formatRef } from "@/lib/scripture/parser";
import { PrayerVerse, SINGING_QUIET_MS } from "./prayer-verse";

const said = (p: PrayerVerse, text: string, now: number, singing = false) => {
  const r = p.hear(text, singing, now);
  return r ? formatRef(r) : null;
};

describe("a verse said in prayer, in the Song Lyrics console", () => {
  // Hope Nation, 8 November 2026, between songs.
  it("is offered when nobody is singing", () => {
    const p = new PrayerVerse();
    expect(said(p, "Father, your word says in Isaiah forty three verse nineteen, behold I will do a new thing", 0)).toBe("Isaiah 43:19");
  });

  it("is not offered while they sing, or just after", () => {
    const p = new PrayerVerse();
    expect(said(p, "The Lord is my shepherd, Psalm twenty three verse one", 0, true)).toBeNull();
    expect(said(p, "Psalm twenty three verse one", 5_000)).toBeNull();
    expect(said(p, "Psalm twenty three verse one", SINGING_QUIET_MS + 1)).toBe("Psalm 23:1");
  });

  it("is offered once, not every time it's said", () => {
    const p = new PrayerVerse();
    expect(said(p, "Isaiah 43:19", 0)).toBe("Isaiah 43:19");
    expect(said(p, "Isaiah 43:19", 10_000)).toBeNull();
  });

  it("needs the reference said in full", () => {
    const p = new PrayerVerse();
    expect(said(p, "we thank you for John and his family", 0)).toBeNull();
    expect(said(p, "Isaiah forty three", 0)).toBeNull();
  });
});
